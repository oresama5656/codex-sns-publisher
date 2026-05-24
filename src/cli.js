import path from "node:path";
import { checkChromeDebug, launchChromeDebug } from "./chrome-debug.js";
import { createDraft, loadCreateDraftPayload } from "./drafts/create-draft.js";
import { rebuildDraftIndex } from "./drafts/index.js";
import {
  approveDraft,
  discardDraft,
  duplicateDraft,
  reapproveDraft,
  updateDraft,
} from "./drafts/manage-drafts.js";
import { loadApprovedQueue } from "./queue/approved-queue.js";
import { processApprovedQueue } from "./queue/process-approved.js";
import { runPostMode } from "./publish-runner.js";
import { runReviewMode } from "./review-runner.js";
import { loadLocalSettings } from "./settings.js";

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = {};

  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];

    if (!token.startsWith("--")) {
      continue;
    }

    const key = token.slice(2);
    const next = rest[index + 1];

    if (!next || next.startsWith("--")) {
      options[key] = "true";
      continue;
    }

    options[key] = next;
    index += 1;
  }

  return { command, options };
}

function parseBoolean(value, fallback) {
  if (value == null) {
    return fallback;
  }

  return value !== "false";
}

function parseInteger(value, fallback) {
  if (value == null) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);

  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer but received '${value}'.`);
  }

  return parsed;
}

function requireOption(options, key, message) {
  if (!options[key]) {
    throw new Error(message);
  }

  return options[key];
}

function baseRunnerOptions(options) {
  return {
    userDataDir: options["user-data-dir"] ? path.resolve(options["user-data-dir"]) : path.resolve(".local/browser-profile"),
    outputRoot: options["output-root"] ? path.resolve(options["output-root"]) : path.resolve("runs"),
    headless: parseBoolean(options.headless, true),
    composeTimeoutMs: parseInteger(options["compose-timeout-ms"], 120000),
    connectOverCdpUrl: options["cdp-url"] ?? null,
  };
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2));

  if (command === "draft-create") {
    const settings = await loadLocalSettings(options.settings);
    const payload = options.payload
      ? await loadCreateDraftPayload(options.payload)
      : {
          postText: options["post-text"],
          sourceContext: options["source-context"],
          triggerText: options["trigger-text"] ?? "これXにして",
          notes: options.notes ?? "",
          channel: options.channel ?? "x",
        };

    const result = await createDraft({
      stateRoot: settings.state_root,
      channel: payload.channel ?? "x",
      postText: payload.postText ?? payload.post_text,
      sourceContext: payload.sourceContext ?? payload.source_context,
      triggerText: payload.triggerText ?? payload.trigger_text ?? "これXにして",
      notes: payload.notes ?? "",
      createdAt: payload.createdAt ?? payload.created_at,
    });

    process.stdout.write(
      `${JSON.stringify(
        {
          status: "draft_saved",
          draftId: result.draft.id,
          draftPath: result.draftPath,
          draftsIndexPath: result.draftsIndexPath,
          preview: result.preview,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === "draft-index") {
    const settings = await loadLocalSettings(options.settings);
    const result = await rebuildDraftIndex(settings.state_root);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (command === "draft-approve") {
    const settings = await loadLocalSettings(options.settings);
    const draftId = requireOption(options, "draft-id", "Missing required option --draft-id <id>.");
    const result = await approveDraft(settings.state_root, draftId);
    process.stdout.write(
      `${JSON.stringify(
        {
          status: "approved",
          draftId: result.draft.id,
          queuePosition: result.queuePosition,
          preview: result.preview,
          draftsIndexPath: result.draftsIndexPath,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === "draft-reapprove") {
    const settings = await loadLocalSettings(options.settings);
    const draftId = requireOption(options, "draft-id", "Missing required option --draft-id <id>.");
    const result = await reapproveDraft(settings.state_root, draftId);
    process.stdout.write(
      `${JSON.stringify(
        {
          status: "reapproved",
          draftId: result.draft.id,
          queuePosition: result.queuePosition,
          preview: result.preview,
          draftsIndexPath: result.draftsIndexPath,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === "draft-discard") {
    const settings = await loadLocalSettings(options.settings);
    const draftId = requireOption(options, "draft-id", "Missing required option --draft-id <id>.");
    const result = await discardDraft(settings.state_root, draftId);
    process.stdout.write(
      `${JSON.stringify(
        {
          status: "discarded",
          draftId: result.draft.id,
          draftsIndexPath: result.draftsIndexPath,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === "draft-update") {
    const settings = await loadLocalSettings(options.settings);
    const draftId = requireOption(options, "draft-id", "Missing required option --draft-id <id>.");
    const result = await updateDraft(settings.state_root, draftId, {
      postText: options["post-text"],
      sourceContext: options["source-context"],
      notes: options.notes,
      triggerText: options["trigger-text"],
    });
    process.stdout.write(
      `${JSON.stringify(
        {
          status: "updated",
          draftId: result.draft.id,
          draftStatus: result.draft.status,
          preview: result.preview,
          draftsIndexPath: result.draftsIndexPath,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === "draft-duplicate") {
    const settings = await loadLocalSettings(options.settings);
    const draftId = requireOption(options, "draft-id", "Missing required option --draft-id <id>.");
    const result = await duplicateDraft(settings.state_root, draftId);
    process.stdout.write(
      `${JSON.stringify(
        {
          status: "duplicated",
          draftId: result.draft.id,
          draftPath: result.draftPath,
          preview: result.preview,
          draftsIndexPath: result.draftsIndexPath,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === "queue-show") {
    const settings = await loadLocalSettings(options.settings);
    const result = await loadApprovedQueue(settings.state_root);
    process.stdout.write(`${JSON.stringify(result.queue, null, 2)}\n`);
    return;
  }

  if (command === "queue-process") {
    const settings = await loadLocalSettings(options.settings);
    const mode = options.mode ?? "review";
    const result = await processApprovedQueue({
      stateRoot: settings.state_root,
      mode,
      baseUrl: options["base-url"] ?? undefined,
      ...baseRunnerOptions(options),
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (!["review_ready", "posted", "no_op"].includes(result.status)) {
      process.exitCode = 1;
    }
    return;
  }

  if (command === "chrome-open") {
    const result = await launchChromeDebug({
      chromePath: options["chrome-path"] ?? null,
      port: parseInteger(options.port, 9222),
      profileDir: options["profile-dir"] ?? ".chrome-debug-profile",
      startUrl: options.url ?? "https://x.com/home",
    });

    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (command === "chrome-check") {
    const cdpUrl = options["cdp-url"] ?? "http://127.0.0.1:9222";
    const result = await checkChromeDebug(cdpUrl);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (command === "post") {
    requireOption(options, "post", "Missing required option --post <path>.");
    requireOption(options, "base-url", "Missing required option --base-url <url>.");

    const result = await runPostMode({
      postPath: path.resolve(options.post),
      baseUrl: options["base-url"],
      ...baseRunnerOptions(options),
    });

    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

    if (result.status !== "posted") {
      process.exitCode = 1;
    }

    return;
  }

  if (command !== "review") {
    throw new Error(
      "Supported commands are 'draft-create', 'draft-index', 'draft-approve', 'draft-reapprove', 'draft-discard', 'draft-update', 'draft-duplicate', 'queue-show', 'queue-process', 'review', 'post', 'chrome-open', and 'chrome-check'.",
    );
  }

  requireOption(options, "post", "Missing required option --post <path>.");
  requireOption(options, "base-url", "Missing required option --base-url <url>.");

  const result = await runReviewMode({
    postPath: path.resolve(options.post),
    baseUrl: options["base-url"],
    ...baseRunnerOptions(options),
  });

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

  if (result.status !== "review_ready") {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
