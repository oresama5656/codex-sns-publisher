import { rebuildDraftIndex, buildDraftPreview } from "./index.js";
import { loadDraftById, saveDraft } from "./store.js";
import {
  addApprovedQueueEntry,
  loadApprovedQueue,
  removeApprovedQueueEntry,
} from "../queue/approved-queue.js";

function nowIso() {
  return new Date().toISOString();
}

function assertEditableDraft(draft) {
  if (draft.status === "posted") {
    throw new Error("Posted drafts cannot be edited.");
  }
}

export async function approveDraft(stateRoot, draftId, { approvedAt = nowIso(), allowStatuses = ["draft", "needs_review"] } = {}) {
  const draft = await loadDraftById(stateRoot, draftId);

  if (!allowStatuses.includes(draft.status) && draft.status !== "approved") {
    throw new Error(`Draft ${draftId} cannot be approved from status '${draft.status}'.`);
  }

  draft.status = "approved";
  draft.approved_at = approvedAt;
  draft.last_reviewed_at = null;
  draft.last_review_result = null;
  draft.last_error = null;
  await saveDraft(draft);

  const queue = await addApprovedQueueEntry(stateRoot, {
    draft_id: draft.id,
    approved_at: draft.approved_at,
    channel: draft.channel,
  });

  const indexResult = await rebuildDraftIndex(stateRoot);

  return {
    draft,
    queuePosition: queue.findIndex((entry) => entry.draft_id === draft.id) + 1,
    draftsIndexPath: indexResult.draftsIndexPath,
    preview: buildDraftPreview(draft),
  };
}

export async function reapproveDraft(stateRoot, draftId, options = {}) {
  return approveDraft(stateRoot, draftId, {
    ...options,
    allowStatuses: ["needs_review", "draft"],
  });
}

export async function discardDraft(stateRoot, draftId) {
  const draft = await loadDraftById(stateRoot, draftId);
  assertEditableDraft(draft);

  draft.status = "discarded";
  draft.approved_at = null;
  draft.last_reviewed_at = null;
  draft.last_review_result = null;
  draft.last_error = null;
  await saveDraft(draft);
  await removeApprovedQueueEntry(stateRoot, draftId);
  const indexResult = await rebuildDraftIndex(stateRoot);

  return {
    draft,
    draftsIndexPath: indexResult.draftsIndexPath,
  };
}

export async function updateDraft(stateRoot, draftId, { postText, sourceContext, notes, triggerText } = {}) {
  const draft = await loadDraftById(stateRoot, draftId);
  assertEditableDraft(draft);

  if (typeof postText === "string" && postText.length > 0) {
    draft.post_text = postText;
  }

  if (typeof sourceContext === "string" && sourceContext.length > 0) {
    draft.source_context = sourceContext;
  }

  if (typeof notes === "string") {
    draft.notes = notes;
  }

  if (typeof triggerText === "string" && triggerText.length > 0) {
    draft.trigger_text = triggerText;
  }

  if (draft.status === "approved") {
    draft.status = "draft";
    draft.approved_at = null;
    draft.last_reviewed_at = null;
    draft.last_review_result = null;
    draft.last_error = null;
    await removeApprovedQueueEntry(stateRoot, draftId);
  }

  await saveDraft(draft);
  const indexResult = await rebuildDraftIndex(stateRoot);

  return {
    draft,
    draftsIndexPath: indexResult.draftsIndexPath,
    preview: buildDraftPreview(draft),
  };
}

export async function duplicateDraft(stateRoot, draftId, { createdAt = nowIso() } = {}) {
  const draft = await loadDraftById(stateRoot, draftId);

  const { createDraft } = await import("./create-draft.js");
  return createDraft({
    stateRoot,
    channel: draft.channel,
    postText: draft.post_text,
    sourceContext: draft.source_context,
    triggerText: draft.trigger_text,
    notes: draft.notes ? `Reused from ${draft.id}. ${draft.notes}` : `Reused from ${draft.id}.`,
    createdAt,
  });
}

export async function getQueueStatus(stateRoot) {
  const draftIndex = await import("./index.js");
  const { drafts } = await draftIndex.loadDrafts(stateRoot);
  const { queue } = await loadApprovedQueue(stateRoot);

  return {
    drafts,
    queue,
  };
}
