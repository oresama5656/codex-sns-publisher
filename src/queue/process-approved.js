import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { rebuildDraftIndex, loadDrafts } from "../drafts/index.js";
import { loadDraftById, saveDraft } from "../drafts/store.js";
import { ensureStateDirectories } from "../state/paths.js";
import { findNextQueueEntry, loadApprovedQueue, removeApprovedQueueEntry } from "./approved-queue.js";
import { runReviewMode } from "../review-runner.js";
import { runPostMode } from "../publish-runner.js";

function buildQueueItemFromDraft(draft) {
  return {
    id: draft.id,
    channel: draft.channel,
    status: "approved",
    post_text: draft.post_text,
    images: [],
  };
}

function defaultBaseUrlForMode(mode) {
  return mode === "post" ? "https://x.com/home" : "https://x.com/compose/post";
}

export async function processApprovedQueue({
  stateRoot,
  mode = "review",
  baseUrl = defaultBaseUrlForMode(mode),
  userDataDir = ".local/browser-profile",
  headless = true,
  composeTimeoutMs = 120000,
  connectOverCdpUrl = null,
}) {
  const { drafts } = await loadDrafts(stateRoot);
  const draftsById = new Map(drafts.map((draft) => [draft.id, draft]));
  const { queue } = await loadApprovedQueue(stateRoot);
  const nextEntry = findNextQueueEntry(queue, draftsById, mode);

  if (!nextEntry) {
    return {
      status: "no_op",
      mode,
      reason: queue.length === 0 ? "approved_queue_empty" : "no_review_needed",
      approvedCount: queue.length,
    };
  }

  const draft = await loadDraftById(stateRoot, nextEntry.draft_id);
  const paths = await ensureStateDirectories(stateRoot);
  const tempDir = await mkdtemp(path.join(tmpdir(), "sns-publisher-queue-"));
  const tempPostPath = path.join(tempDir, `${draft.id}.json`);

  await writeFile(tempPostPath, `${JSON.stringify(buildQueueItemFromDraft(draft), null, 2)}\n`, "utf8");

  try {
    const runnerInput = {
      postPath: tempPostPath,
      baseUrl,
      userDataDir,
      outputRoot: paths.reviewResultsDir,
      headless,
      composeTimeoutMs,
      connectOverCdpUrl,
    };

    const result = mode === "post" ? await runPostMode(runnerInput) : await runReviewMode(runnerInput);

    if (result.status === "review_ready") {
      draft.last_reviewed_at = result.createdAt;
      draft.last_review_result = "ok";
      draft.last_error = null;
      await saveDraft(draft);
      await rebuildDraftIndex(stateRoot);

      return {
        ...result,
        queueAction: "kept",
      };
    }

    if (result.status === "posted") {
      draft.status = "posted";
      draft.posted_at = result.createdAt;
      draft.last_review_result = "ok";
      draft.last_reviewed_at = result.createdAt;
      draft.last_error = null;
      await saveDraft(draft);
      await removeApprovedQueueEntry(stateRoot, draft.id);
      await rebuildDraftIndex(stateRoot);

      return {
        ...result,
        queueAction: "removed",
      };
    }

    draft.status = "needs_review";
    draft.last_reviewed_at = result.createdAt;
    draft.last_review_result = "failed";
    draft.last_error = result.error ?? "Unknown error";
    await saveDraft(draft);
    await removeApprovedQueueEntry(stateRoot, draft.id);
    await rebuildDraftIndex(stateRoot);

    return {
      ...result,
      queueAction: "removed",
    };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
