const COMPOSER_SELECTORS = [
  '[data-testid="tweetTextarea_0"]',
  '[aria-label="Post text"]',
  '[role="textbox"][data-testid*="tweetTextarea"]',
  'div[role="textbox"]',
];

const SUBMIT_SELECTORS = [
  '[data-testid="tweetButtonInline"]',
  '[data-testid="tweetButton"]',
  'button:has-text("Post")',
  'button:has-text("ポストする")',
];

export async function openComposer(page, baseUrl) {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
}

function isLoginUrl(url) {
  return url.includes("x.com/i/jf/onboarding/web") || url.includes("mode=login");
}

export async function locateComposer(page, { timeoutMs = 120000, pollIntervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    for (const selector of COMPOSER_SELECTORS) {
      const locator = page.locator(selector).first();
      try {
        if ((await locator.count()) > 0 && (await locator.isVisible())) {
          return locator;
        }
      } catch {
        // Keep polling until the deadline.
      }
    }

    await page.waitForTimeout(pollIntervalMs);
  }

  if (isLoginUrl(page.url())) {
    throw new Error(
      "X is still showing the login flow. Finish logging in in the opened browser window, then rerun or increase --compose-timeout-ms.",
    );
  }

  throw new Error("Could not find the X composer textbox.");
}

export async function fillComposer(page, text, options = {}) {
  const composer = await locateComposer(page, options);
  const tagName = await composer.evaluate((node) => node.tagName.toLowerCase());
  const isContentEditable = await composer.evaluate((node) => node.isContentEditable);

  if (tagName === "textarea" || tagName === "input") {
    await composer.fill(text);
  } else if (isContentEditable) {
    await composer.evaluate((node) => {
      node.focus();
    });
    await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(text, { delay: 15 });
  } else {
    await composer.click({ force: true });
    await page.keyboard.insertText(text);
  }

  const currentValue = await composer.inputValue().catch(async () => {
    return composer.evaluate((node) => {
      if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) {
        return node.value;
      }

      return node.textContent ?? "";
    });
  });

  return { currentValue };
}

export async function locateSubmitButton(page) {
  for (const selector of SUBMIT_SELECTORS) {
    const locator = page.locator(selector);

    try {
      const count = await locator.count();

      for (let index = 0; index < count; index += 1) {
        const candidate = locator.nth(index);

        if ((await candidate.isVisible()) && (await candidate.isEnabled())) {
          return candidate;
        }
      }

      for (let index = 0; index < count; index += 1) {
        const candidate = locator.nth(index);

        if (await candidate.isVisible()) {
          return candidate;
        }
      }
    } catch {
      // Try the next selector.
    }
  }

  throw new Error("Could not find the X submit button.");
}

export async function isSubmitButtonEnabled(page) {
  try {
    const button = await locateSubmitButton(page);
    return button.isEnabled();
  } catch {
    return false;
  }
}

export async function pasteIntoComposer(page, text, options = {}) {
  const composer = await locateComposer(page, options);
  await composer.evaluate((node) => {
    node.focus();
  });
  await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
  await page.keyboard.press("Backspace");
  await page.evaluate(async (value) => {
    await navigator.clipboard.writeText(value);
  }, text);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+V" : "Control+V");

  return composer.evaluate((node) => node.textContent ?? "");
}

export async function submitPost(page) {
  const submitButton = await locateSubmitButton(page);
  try {
    await submitButton.click({ timeout: 5000 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (!message.includes("intercepts pointer events")) {
      throw error;
    }

    await page.waitForTimeout(500);

    try {
      await submitButton.click({ force: true, timeout: 5000 });
    } catch {
      await page.keyboard.press(process.platform === "darwin" ? "Meta+Enter" : "Control+Enter");
    }
  }

  return {
    submitButtonText: (await submitButton.textContent()) ?? "",
  };
}
