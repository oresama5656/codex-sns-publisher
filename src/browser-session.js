import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

export async function openBrowserSession({
  userDataDir,
  headless,
  connectOverCdpUrl,
}) {
  if (connectOverCdpUrl) {
    const browser = await chromium.connectOverCDP(connectOverCdpUrl);
    const context = browser.contexts()[0];

    if (!context) {
      throw new Error(
        "Connected to Chrome over CDP, but no browser context was available. Make sure Chrome was started with --remote-debugging-port.",
      );
    }

    return {
      context,
      async close() {
        await browser.close();
      },
    };
  }

  const resolvedUserDataDir = path.resolve(userDataDir);
  await mkdir(resolvedUserDataDir, { recursive: true });

  const context = await chromium.launchPersistentContext(resolvedUserDataDir, {
    headless,
    viewport: { width: 1440, height: 1100 },
  });

  return {
    context,
    async close() {
      await context.close();
    },
  };
}
