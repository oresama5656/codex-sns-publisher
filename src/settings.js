import { readFile } from "node:fs/promises";
import path from "node:path";
import { stripBom } from "./utils/json.js";

const DEFAULT_SETTINGS_PATH = path.resolve("local.settings.json");

export async function loadLocalSettings(settingsPath = DEFAULT_SETTINGS_PATH) {
  const raw = await readFile(settingsPath, "utf8");
  const settings = JSON.parse(stripBom(raw));

  if (!settings.state_root || typeof settings.state_root !== "string") {
    throw new Error("local.settings.json requires a string state_root.");
  }

  return {
    ...settings,
    state_root: path.resolve(settings.state_root),
  };
}

export function resolveSettingsPath(settingsPath = DEFAULT_SETTINGS_PATH) {
  return path.resolve(settingsPath);
}
