import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ensureStateDirectories } from "../state/paths.js";
import { stripBom } from "../utils/json.js";

export async function loadDraftFromPath(draftPath) {
  const raw = await readFile(draftPath, "utf8");
  const draft = JSON.parse(stripBom(raw));
  return {
    ...draft,
    file_path: draftPath,
  };
}

export async function loadDraftById(stateRoot, draftId) {
  const paths = await ensureStateDirectories(stateRoot);
  const draftPath = path.join(paths.draftsDir, `${draftId}.json`);
  return loadDraftFromPath(draftPath);
}

export async function saveDraft(draft) {
  const { file_path: filePath, ...serializableDraft } = draft;
  await writeFile(filePath, `${JSON.stringify(serializableDraft, null, 2)}\n`, "utf8");
  return {
    ...serializableDraft,
    file_path: filePath,
  };
}
