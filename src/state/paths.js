import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";

export function getStatePaths(stateRoot) {
  const resolvedStateRoot = path.resolve(stateRoot);
  const draftsDir = path.join(resolvedStateRoot, "drafts");
  const logsDir = path.join(resolvedStateRoot, "logs");
  const reviewResultsDir = path.join(resolvedStateRoot, "review-results");
  const approvedQueuePath = path.join(resolvedStateRoot, "approved-queue.json");
  const draftsIndexPath = path.join(draftsDir, "index.md");

  return {
    stateRoot: resolvedStateRoot,
    draftsDir,
    logsDir,
    reviewResultsDir,
    approvedQueuePath,
    draftsIndexPath,
  };
}

export async function ensureStateDirectories(stateRoot) {
  const paths = getStatePaths(stateRoot);

  await mkdir(paths.draftsDir, { recursive: true });
  await mkdir(paths.logsDir, { recursive: true });
  await mkdir(paths.reviewResultsDir, { recursive: true });

  return paths;
}

export async function listDraftJsonFiles(draftsDir) {
  const entries = await readdir(draftsDir, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && entry.name.startsWith("draft-") && entry.name.endsWith(".json"))
    .map((entry) => path.join(draftsDir, entry.name))
    .sort();
}
