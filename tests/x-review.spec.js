import { test, expect } from "playwright/test";
import { createServer } from "node:http";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runPostMode } from "../src/publish-runner.js";
import { runReviewMode } from "../src/review-runner.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.resolve(__dirname, "../fixtures/x-compose.html");
const sampleQueuePath = path.resolve(__dirname, "../queue/sample-x-post.json");

async function startFixtureServer(html) {
  return await new Promise((resolve) => {
    const server = createServer((request, response) => {
      if (request.url === "/compose/post") {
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
        url: `http://127.0.0.1:${address.port}/compose/post`,
      });
    });
  });
}

test("review mode fills text and saves screenshot evidence", async () => {
  const html = await readFile(fixturePath, "utf8");
  const fixtureServer = await startFixtureServer(html);
  const userDataDir = await mkdtemp(path.join(tmpdir(), "sns-publisher-user-"));
  const outputRoot = await mkdtemp(path.join(tmpdir(), "sns-publisher-runs-"));

  try {
    const result = await runReviewMode({
      postPath: sampleQueuePath,
      baseUrl: fixtureServer.url,
      userDataDir,
      outputRoot,
      headless: true,
    });

    expect(result.status).toBe("review_ready");
    expect(result.insertedText).toContain("CodexでXの自動投稿レイヤを分けると");
    await expect(async () => readFile(result.screenshotPath)).not.toThrow();
    await expect(async () => readFile(result.logPath, "utf8")).not.toThrow();
  } finally {
    await fixtureServer.close();
  }
});

test("review mode rejects queue items that are not approved", async () => {
  const queueDir = await mkdtemp(path.join(tmpdir(), "sns-publisher-invalid-"));
  const invalidQueuePath = path.join(queueDir, "invalid-post.json");

  await writeFile(
    invalidQueuePath,
    `${JSON.stringify({
      id: "not-approved",
      channel: "x",
      status: "draft",
      post_text: "should fail",
    })}\n`,
    "utf8",
  );

  await expect(
    runReviewMode({
      postPath: invalidQueuePath,
      baseUrl: "http://127.0.0.1:9/compose/post",
      userDataDir: queueDir,
      outputRoot: queueDir,
      headless: true,
    }),
  ).rejects.toThrow("Queue item status must be 'approved'.");
});

test("review mode waits for a delayed composer before failing", async () => {
  const html = `<!DOCTYPE html>
<html lang="ja">
<head><meta charset="utf-8"><title>Delayed Compose</title></head>
<body>
  <main>
    <div id="app">loading</div>
    <script>
      window.setTimeout(() => {
        document.getElementById("app").innerHTML =
          '<textarea data-testid="tweetTextarea_0" aria-label="Post text"></textarea>';
      }, 1500);
    </script>
  </main>
</body>
</html>`;

  const fixtureServer = await startFixtureServer(html);
  const userDataDir = await mkdtemp(path.join(tmpdir(), "sns-publisher-delay-user-"));
  const outputRoot = await mkdtemp(path.join(tmpdir(), "sns-publisher-delay-runs-"));

  try {
    const result = await runReviewMode({
      postPath: sampleQueuePath,
      baseUrl: fixtureServer.url,
      userDataDir,
      outputRoot,
      headless: true,
      composeTimeoutMs: 4000,
    });

    expect(result.status).toBe("review_ready");
    expect(result.insertedText).toContain("Codex");
  } finally {
    await fixtureServer.close();
  }
});

test("post mode clicks submit and records posted status", async () => {
  const html = await readFile(fixturePath, "utf8");
  const fixtureServer = await startFixtureServer(html);
  const userDataDir = await mkdtemp(path.join(tmpdir(), "sns-publisher-post-user-"));
  const outputRoot = await mkdtemp(path.join(tmpdir(), "sns-publisher-post-runs-"));

  try {
    const result = await runPostMode({
      postPath: sampleQueuePath,
      baseUrl: fixtureServer.url,
      userDataDir,
      outputRoot,
      headless: true,
    });

    expect(result.status).toBe("posted");
    expect(result.composeUrl).toContain("#posted");
    expect(result.submitButtonText).toContain("Post");
    await expect(async () => readFile(result.screenshotPath)).not.toThrow();
  } finally {
    await fixtureServer.close();
  }
});
