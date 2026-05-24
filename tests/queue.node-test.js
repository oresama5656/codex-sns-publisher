import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { approveDraft, discardDraft, updateDraft } from "../src/drafts/manage-drafts.js";
import { createDraft } from "../src/drafts/create-draft.js";
import { loadDraftById } from "../src/drafts/store.js";
import { loadApprovedQueue } from "../src/queue/approved-queue.js";
import { processApprovedQueue } from "../src/queue/process-approved.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.resolve(__dirname, "../fixtures/x-compose.html");

async function startServerForHtml(html) {
  return await new Promise((resolve) => {
    const server = createServer((request, response) => {
      if (request.url === "/compose/post" || request.url === "/home") {
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        response.end(html);
        return;
      }

      response.writeHead(404);
      response.end("not found");
    });

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        close: () =>
          new Promise((closeResolve, closeReject) => {
            server.close((error) => {
              if (error) {
                closeReject(error);
                return;
              }

              closeResolve();
            });
          }),
        composeUrl: `http://127.0.0.1:${address.port}/compose/post`,
        homeUrl: `http://127.0.0.1:${address.port}/home`,
      });
    });
  });
}

test("approveDraft adds the draft to approved-queue.json", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-queue-approve-"));
  const draft = await createDraft({
    stateRoot,
    postText: "Queue approval should create one approved entry.",
    sourceContext: "queue approval flow",
    createdAt: "2026-05-25T00:00:00.000Z",
  });

  const result = await approveDraft(stateRoot, draft.draft.id, {
    approvedAt: "2026-05-25T01:00:00.000Z",
  });

  assert.equal(result.queuePosition, 1);
  const { queue } = await loadApprovedQueue(stateRoot);
  assert.deepEqual(queue, [
    {
      draft_id: draft.draft.id,
      approved_at: "2026-05-25T01:00:00.000Z",
      channel: "x",
    },
  ]);
});

test("updateDraft on an approved draft resets it back to draft and removes it from queue", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-queue-update-"));
  const created = await createDraft({
    stateRoot,
    postText: "Original text",
    sourceContext: "approved edit flow",
  });
  await approveDraft(stateRoot, created.draft.id);

  const result = await updateDraft(stateRoot, created.draft.id, {
    postText: "Updated text",
  });

  assert.equal(result.draft.status, "draft");
  assert.equal(result.draft.post_text, "Updated text");
  const { queue } = await loadApprovedQueue(stateRoot);
  assert.deepEqual(queue, []);
});

test("discardDraft marks the draft as discarded and removes it from queue", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-queue-discard-"));
  const created = await createDraft({
    stateRoot,
    postText: "Discard me",
    sourceContext: "discard flow",
  });
  await approveDraft(stateRoot, created.draft.id);

  await discardDraft(stateRoot, created.draft.id);
  const discarded = await loadDraftById(stateRoot, created.draft.id);
  const { queue } = await loadApprovedQueue(stateRoot);

  assert.equal(discarded.status, "discarded");
  assert.deepEqual(queue, []);
});

test("processApprovedQueue in review mode keeps the queue and marks the draft reviewed", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-queue-review-"));
  const userDataDir = await mkdtemp(path.join(tmpdir(), "sns-queue-review-user-"));
  const html = await readFile(fixturePath, "utf8");
  const server = await startServerForHtml(html);
  const created = await createDraft({
    stateRoot,
    postText: "Review should stop before posting.",
    sourceContext: "review automation flow",
  });
  await approveDraft(stateRoot, created.draft.id);

  try {
    const result = await processApprovedQueue({
      stateRoot,
      mode: "review",
      baseUrl: server.composeUrl,
      userDataDir,
      headless: true,
      composeTimeoutMs: 10000,
    });

    assert.equal(result.status, "review_ready");
    assert.equal(result.queueAction, "kept");
    const reviewedDraft = await loadDraftById(stateRoot, created.draft.id);
    assert.equal(reviewedDraft.last_review_result, "ok");
    const { queue } = await loadApprovedQueue(stateRoot);
    assert.equal(queue.length, 1);
  } finally {
    await server.close();
  }
});

test("processApprovedQueue in post mode posts the first approved draft and removes it from queue", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-queue-post-"));
  const userDataDir = await mkdtemp(path.join(tmpdir(), "sns-queue-post-user-"));
  const html = await readFile(fixturePath, "utf8");
  const server = await startServerForHtml(html);
  const created = await createDraft({
    stateRoot,
    postText: "Post mode should publish the first approved draft.",
    sourceContext: "post automation flow",
  });
  await approveDraft(stateRoot, created.draft.id);

  try {
    const result = await processApprovedQueue({
      stateRoot,
      mode: "post",
      baseUrl: server.homeUrl,
      userDataDir,
      headless: true,
      composeTimeoutMs: 10000,
    });

    assert.equal(result.status, "posted");
    assert.equal(result.queueAction, "removed");
    const postedDraft = await loadDraftById(stateRoot, created.draft.id);
    assert.equal(postedDraft.status, "posted");
    const { queue } = await loadApprovedQueue(stateRoot);
    assert.deepEqual(queue, []);
  } finally {
    await server.close();
  }
});

test("processApprovedQueue failure moves the draft to needs_review and removes it from queue", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-queue-fail-"));
  const userDataDir = await mkdtemp(path.join(tmpdir(), "sns-queue-fail-user-"));
  const server = await startServerForHtml("<html><body><p>missing composer</p></body></html>");
  const created = await createDraft({
    stateRoot,
    postText: "This should fall into needs_review.",
    sourceContext: "failure flow",
  });
  await approveDraft(stateRoot, created.draft.id);

  try {
    const result = await processApprovedQueue({
      stateRoot,
      mode: "review",
      baseUrl: server.composeUrl,
      userDataDir,
      headless: true,
      composeTimeoutMs: 1000,
    });

    assert.equal(result.status, "failed");
    const failedDraft = await loadDraftById(stateRoot, created.draft.id);
    assert.equal(failedDraft.status, "needs_review");
    assert.equal(failedDraft.last_review_result, "failed");
    const { queue } = await loadApprovedQueue(stateRoot);
    assert.deepEqual(queue, []);
  } finally {
    await server.close();
  }
});
