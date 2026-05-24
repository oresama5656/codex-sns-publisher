import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import path from "node:path";

const DEFAULT_CHROME_PATHS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
];

async function canAccess(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function resolveChromePath(explicitPath = null) {
  const candidates = [];

  if (explicitPath) {
    candidates.push(explicitPath);
  }

  if (process.env.LOCALAPPDATA) {
    candidates.push(
      `${process.env.LOCALAPPDATA.replace(/\\/g, "/")}/Google/Chrome/Application/chrome.exe`,
    );
  }

  candidates.push(...DEFAULT_CHROME_PATHS);

  for (const candidate of candidates) {
    const normalized = path.normalize(candidate);
    if (await canAccess(normalized)) {
      return normalized;
    }
  }

  throw new Error("Could not find Google Chrome. Pass --chrome-path explicitly.");
}

export async function launchChromeDebug({
  chromePath,
  port = 9222,
  profileDir = ".chrome-debug-profile",
  startUrl = "https://x.com/home",
}) {
  const resolvedChromePath = await resolveChromePath(chromePath);
  const resolvedProfileDir = path.resolve(profileDir);

  const child = spawn(
    resolvedChromePath,
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${resolvedProfileDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      startUrl,
    ],
    {
      detached: true,
      stdio: "ignore",
    },
  );

  child.unref();

  return {
    chromePath: resolvedChromePath,
    cdpUrl: `http://127.0.0.1:${port}`,
    pid: child.pid,
    profileDir: resolvedProfileDir,
    startUrl,
  };
}

export async function fetchJson(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Request failed with ${response.status} ${response.statusText}.`);
  }

  return response.json();
}

export async function checkChromeDebug(cdpUrl) {
  const version = await fetchJson(`${cdpUrl}/json/version`);
  const targets = await fetchJson(`${cdpUrl}/json/list`);

  return {
    browser: version.Browser,
    webSocketDebuggerUrl: version.webSocketDebuggerUrl,
    targetCount: Array.isArray(targets) ? targets.length : 0,
    targets: Array.isArray(targets)
      ? targets.map((target) => ({
          id: target.id,
          title: target.title,
          type: target.type,
          url: target.url,
        }))
      : [],
  };
}
