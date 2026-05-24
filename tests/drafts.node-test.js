import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDraft } from "../src/drafts/create-draft.js";
import { rebuildDraftIndex } from "../src/drafts/index.js";
import { loadLocalSettings } from "../src/settings.js";

test("createDraft saves a draft JSON and updates index.md", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-publisher-state-"));
  const createdAt = "2026-05-24T12:34:56.000Z";

  const result = await createDraft({
    stateRoot,
    postText: "Codex made the draft automatically and it genuinely felt useful.",
    sourceContext: "grill-me conversation about the X draft workflow",
    triggerText: "これXにして",
    createdAt,
  });

  assert.equal(result.draft.id, "draft-20260524-001");
  assert.equal(result.draft.status, "draft");

  const draftJson = JSON.parse(await readFile(result.draftPath, "utf8"));
  assert.equal(draftJson.post_text, "Codex made the draft automatically and it genuinely felt useful.");

  const indexMarkdown = await readFile(result.draftsIndexPath, "utf8");
  assert.match(indexMarkdown, /# X Draft Index/);
  assert.match(indexMarkdown, /## Drafts/);
  assert.match(indexMarkdown, /grill-me conversation about the X draft workflow/);
});

test("createDraft increments the daily sequence for each draft", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-publisher-seq-"));
  const createdAt = "2026-05-24T12:00:00.000Z";

  const first = await createDraft({
    stateRoot,
    postText: "First draft",
    sourceContext: "First source chunk",
    createdAt,
  });

  const second = await createDraft({
    stateRoot,
    postText: "Second draft",
    sourceContext: "Second source chunk",
    createdAt: "2026-05-24T13:00:00.000Z",
  });

  assert.equal(first.draft.id, "draft-20260524-001");
  assert.equal(second.draft.id, "draft-20260524-002");
});

test("loadLocalSettings resolves state_root to an absolute path", async () => {
  const settingsDir = await mkdtemp(path.join(tmpdir(), "sns-publisher-settings-"));
  const settingsPath = path.join(settingsDir, "local.settings.json");

  await writeFile(
    settingsPath,
    `${JSON.stringify(
      {
        state_root: path.join(settingsDir, "state-root"),
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  const settings = await loadLocalSettings(settingsPath);

  assert.equal(settings.state_root, path.resolve(path.join(settingsDir, "state-root")));
});

test("rebuildDraftIndex keeps approved queue sorted by approved_at", async () => {
  const stateRoot = await mkdtemp(path.join(tmpdir(), "sns-publisher-approved-"));

  const first = await createDraft({
    stateRoot,
    postText: "Approved first",
    sourceContext: "Source A",
    createdAt: "2026-05-24T10:00:00.000Z",
  });

  const second = await createDraft({
    stateRoot,
    postText: "Approved second",
    sourceContext: "Source B",
    createdAt: "2026-05-24T11:00:00.000Z",
  });

  const firstJson = JSON.parse(await readFile(first.draftPath, "utf8"));
  firstJson.status = "approved";
  firstJson.approved_at = "2026-05-24T12:00:00.000Z";
  await writeFile(first.draftPath, `${JSON.stringify(firstJson, null, 2)}\n`, "utf8");

  const secondJson = JSON.parse(await readFile(second.draftPath, "utf8"));
  secondJson.status = "approved";
  secondJson.approved_at = "2026-05-24T13:00:00.000Z";
  await writeFile(second.draftPath, `${JSON.stringify(secondJson, null, 2)}\n`, "utf8");

  await rebuildDraftIndex(stateRoot);
  const indexMarkdown = await readFile(path.join(stateRoot, "drafts", "index.md"), "utf8");

  const firstPosition = indexMarkdown.indexOf("Approved first");
  const secondPosition = indexMarkdown.indexOf("Approved second");

  assert.ok(firstPosition >= 0);
  assert.ok(secondPosition >= 0);
  assert.ok(firstPosition < secondPosition);
});
