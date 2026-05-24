import { readFile, writeFile } from "node:fs/promises";
import { ensureStateDirectories } from "../state/paths.js";
import { stripBom } from "../utils/json.js";

async function readQueueFile(queuePath) {
  try {
    const raw = await readFile(queuePath, "utf8");
    const parsed = JSON.parse(stripBom(raw));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

async function writeQueueFile(queuePath, queue) {
  await writeFile(queuePath, `${JSON.stringify(queue, null, 2)}\n`, "utf8");
}

export async function loadApprovedQueue(stateRoot) {
  const paths = await ensureStateDirectories(stateRoot);
  const queue = await readQueueFile(paths.approvedQueuePath);

  return {
    queue,
    approvedQueuePath: paths.approvedQueuePath,
  };
}

export async function saveApprovedQueue(stateRoot, queue) {
  const paths = await ensureStateDirectories(stateRoot);
  await writeQueueFile(paths.approvedQueuePath, queue);
  return paths.approvedQueuePath;
}

export async function addApprovedQueueEntry(stateRoot, entry) {
  const { queue } = await loadApprovedQueue(stateRoot);
  const filteredQueue = queue.filter((item) => item.draft_id !== entry.draft_id);
  filteredQueue.push(entry);
  await saveApprovedQueue(stateRoot, filteredQueue);
  return filteredQueue;
}

export async function removeApprovedQueueEntry(stateRoot, draftId) {
  const { queue } = await loadApprovedQueue(stateRoot);
  const nextQueue = queue.filter((entry) => entry.draft_id !== draftId);
  await saveApprovedQueue(stateRoot, nextQueue);
  return nextQueue;
}

export function findNextQueueEntry(queue, draftsById, mode = "post") {
  if (mode === "review") {
    return queue.find((entry) => {
      const draft = draftsById.get(entry.draft_id);
      return draft && draft.status === "approved" && draft.last_review_result !== "ok";
    }) ?? null;
  }

  return (
    queue.find((entry) => {
      const draft = draftsById.get(entry.draft_id);
      return draft && draft.status === "approved";
    }) ?? null
  );
}
