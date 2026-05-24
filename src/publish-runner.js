import { openBrowserSession } from "./browser-session.js";
import { writeRunLog, createRunArtifacts } from "./logging/run-artifacts.js";
import {
  openComposer,
  fillComposer,
  isSubmitButtonEnabled,
  pasteIntoComposer,
  submitPost,
} from "./publishers/x.js";
import { loadPost } from "./queue/load-post.js";

export async function runPostMode({
  postPath,
  baseUrl,
  userDataDir = ".local/browser-profile",
  outputRoot = "runs",
  headless = true,
  composeTimeoutMs = 120000,
  connectOverCdpUrl = null,
}) {
  const post = await loadPost(postPath);
  const artifacts = await createRunArtifacts({
    outputRoot,
    postId: post.id,
    mode: "post",
  });

  const browserSession = await openBrowserSession({
    userDataDir,
    headless,
    connectOverCdpUrl,
  });
  const { context } = browserSession;

  const page = context.pages()[0] ?? (await context.newPage());
  let result;

  try {
    await openComposer(page, baseUrl);
    let fillResult = await fillComposer(page, post.post_text, {
      timeoutMs: composeTimeoutMs,
    });

    if (!(await isSubmitButtonEnabled(page))) {
      const pastedText = await pasteIntoComposer(page, post.post_text, {
        timeoutMs: composeTimeoutMs,
      });
      fillResult = { currentValue: pastedText };
      await page.waitForTimeout(1000);
    }

    const submitResult = await submitPost(page);
    await page.waitForTimeout(250);
    await page.screenshot({ path: artifacts.screenshotPath, fullPage: true });

    result = {
      status: "posted",
      mode: "post",
      channel: post.channel,
      postId: post.id,
      composeUrl: page.url(),
      insertedText: fillResult.currentValue,
      submitButtonText: submitResult.submitButtonText,
      screenshotPath: artifacts.screenshotPath,
      logPath: artifacts.logPath,
      runDir: artifacts.runDir,
      composeTimeoutMs,
      connectOverCdpUrl,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    result = {
      status: "failed",
      mode: "post",
      channel: post.channel,
      postId: post.id,
      composeUrl: page.url(),
      error: error instanceof Error ? error.message : String(error),
      screenshotPath: artifacts.screenshotPath,
      logPath: artifacts.logPath,
      runDir: artifacts.runDir,
      composeTimeoutMs,
      connectOverCdpUrl,
      createdAt: new Date().toISOString(),
    };

    try {
      await page.screenshot({ path: artifacts.screenshotPath, fullPage: true });
    } catch {
      // Best effort evidence capture.
    }
  } finally {
    await writeRunLog(artifacts.logPath, result);
    await browserSession.close();
  }

  return result;
}
