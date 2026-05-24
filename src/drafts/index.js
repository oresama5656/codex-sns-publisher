import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ensureStateDirectories, listDraftJsonFiles } from "../state/paths.js";
import { stripBom } from "../utils/json.js";

const STATUS_SECTIONS = [
  { status: "needs_review", heading: "Needs Review", sort: "created_desc" },
  { status: "approved", heading: "Approved Queue", sort: "approved_asc" },
  { status: "draft", heading: "Drafts", sort: "created_desc" },
  { status: "posted", heading: "Posted", sort: "created_desc", limit: 20 },
  { status: "discarded", heading: "Discarded", sort: "created_desc", hiddenByDefault: true },
];

function compareIsoStringsDesc(left, right) {
  return right.localeCompare(left);
}

function compareIsoStringsAsc(left, right) {
  return left.localeCompare(right);
}

function previewText(text, maxLength = 140) {
  if (!text) {
    return "";
  }

  if (text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength - 3)}...`;
}

function renderDraftEntry(draft) {
  return [
    `### ${draft.id}`,
    `- Status: \`${draft.status}\``,
    `- Created: \`${draft.created_at}\``,
    draft.approved_at ? `- Approved: \`${draft.approved_at}\`` : null,
    `- Source: ${draft.source_context}`,
    draft.trigger_text ? `- Trigger: \`${draft.trigger_text}\`` : null,
    draft.notes ? `- Notes: ${draft.notes}` : null,
    `- File: [${path.basename(draft.file_path)}](${draft.file_path.replace(/\\/g, "/")})`,
    "",
    draft.post_text,
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function sortDrafts(drafts, sortMode) {
  const nextDrafts = [...drafts];

  if (sortMode === "approved_asc") {
    nextDrafts.sort((left, right) => {
      const leftApproved = left.approved_at ?? left.created_at;
      const rightApproved = right.approved_at ?? right.created_at;
      return compareIsoStringsAsc(leftApproved, rightApproved);
    });
    return nextDrafts;
  }

  nextDrafts.sort((left, right) => compareIsoStringsDesc(left.created_at, right.created_at));
  return nextDrafts;
}

export async function loadDrafts(stateRoot) {
  const paths = await ensureStateDirectories(stateRoot);
  const draftFiles = await listDraftJsonFiles(paths.draftsDir);

  const drafts = await Promise.all(
    draftFiles.map(async (draftFile) => {
      const raw = await readFile(draftFile, "utf8");
      const draft = JSON.parse(stripBom(raw));
      return {
        ...draft,
        file_path: draftFile,
      };
    }),
  );

  return {
    drafts,
    paths,
  };
}

export async function rebuildDraftIndex(stateRoot) {
  const { drafts, paths } = await loadDrafts(stateRoot);

  const lines = [
    "# X Draft Index",
    "",
    `Generated: \`${new Date().toISOString()}\``,
    "",
  ];

  for (const section of STATUS_SECTIONS) {
    const matchingDrafts = drafts.filter((draft) => draft.status === section.status);
    const sortedDrafts = sortDrafts(matchingDrafts, section.sort);
    const visibleDrafts = section.limit ? sortedDrafts.slice(0, section.limit) : sortedDrafts;

    if (section.hiddenByDefault && visibleDrafts.length === 0) {
      continue;
    }

    lines.push(`## ${section.heading}`, "");

    if (visibleDrafts.length === 0) {
      lines.push("_None_", "");
      continue;
    }

    for (const draft of visibleDrafts) {
      lines.push(renderDraftEntry(draft), "");
    }
  }

  await writeFile(paths.draftsIndexPath, `${lines.join("\n")}\n`, "utf8");

  return {
    draftsCount: drafts.length,
    draftsIndexPath: paths.draftsIndexPath,
  };
}

export function buildDraftPreview(draft) {
  return previewText(draft.post_text, 100);
}
