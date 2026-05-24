import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

function timestampForPath(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, "-");
}

export async function createRunArtifacts({ outputRoot, postId, mode }) {
  const runId = `${timestampForPath()}-${postId}-${mode}`;
  const runDir = path.resolve(outputRoot, runId);

  await mkdir(runDir, { recursive: true });

  return {
    runId,
    runDir,
    screenshotPath: path.join(runDir, "pre-submit.png"),
    logPath: path.join(runDir, "run-log.json"),
  };
}

export async function writeRunLog(logPath, data) {
  await writeFile(logPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}
