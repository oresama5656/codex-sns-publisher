import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { rebuildDraftIndex, buildDraftPreview } from "./index.js";
import { ensureStateDirectories, listDraftJsonFiles } from "../state/paths.js";
import { stripBom } from "../utils/json.js";

function formatDateIdPart(date = new Date()) {
  const year = date.getFullYear().toString();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}${month}${day}`;
}

function nextSequenceForDate(draftFiles, datePart) {
  const matchingSequences = draftFiles
    .map((draftFile) => path.basename(draftFile, ".json"))
    .filter((name) => name.startsWith(`draft-${datePart}-`))
    .map((name) => Number.parseInt(name.slice(-3), 10))
    .filter((value) => !Number.isNaN(value));

  const nextValue = matchingSequences.length === 0 ? 1 : Math.max(...matchingSequences) + 1;
  return `${nextValue}`.padStart(3, "0");
}

function validateCreateDraftInput(input) {
  if (!input.postText || typeof input.postText !== "string") {
    throw new Error("createDraft requires a non-empty postText.");
  }

  if (!input.sourceContext || typeof input.sourceContext !== "string") {
    throw new Error("createDraft requires a non-empty sourceContext.");
  }
}

export async function createDraft({
  stateRoot,
  channel = "x",
  postText,
  sourceContext,
  triggerText = "これXにして",
  notes = "",
  createdAt = new Date().toISOString(),
}) {
  validateCreateDraftInput({ postText, sourceContext });

  const paths = await ensureStateDirectories(stateRoot);
  const draftFiles = await listDraftJsonFiles(paths.draftsDir);
  const datePart = formatDateIdPart(new Date(createdAt));
  const sequence = nextSequenceForDate(draftFiles, datePart);
  const draftId = `draft-${datePart}-${sequence}`;
  const draftPath = path.join(paths.draftsDir, `${draftId}.json`);

  const draft = {
    id: draftId,
    status: "draft",
    channel,
    created_at: createdAt,
    approved_at: null,
    source_context: sourceContext,
    trigger_text: triggerText,
    post_text: postText,
    notes,
    last_reviewed_at: null,
    last_review_result: null,
    last_error: null,
    posted_at: null,
  };

  await writeFile(draftPath, `${JSON.stringify(draft, null, 2)}\n`, "utf8");
  const indexResult = await rebuildDraftIndex(stateRoot);

  return {
    draft,
    draftPath,
    draftsIndexPath: indexResult.draftsIndexPath,
    preview: buildDraftPreview(draft),
  };
}

export async function loadCreateDraftPayload(payloadPath) {
  const raw = await readFile(path.resolve(payloadPath), "utf8");
  return JSON.parse(stripBom(raw));
}
