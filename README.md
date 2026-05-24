# codex-sns-publisher

Browser-driven social publisher for Codex workflows.

## What This Repo Is

- A low-cost posting layer for queue-based social content
- A review-first automation runner
- A place to keep browser adapters, draft state, logs, and screenshots

## What This Repo Is Not

- Not a paid social API client
- Not a credential vault
- Not a mass-posting bot

## Current Scope

This repo now covers two slices:

1. Draft state management for X posts
2. Browser-driven `review` and `post` execution for approved drafts

The intended flow is:

1. another Codex workflow saves one draft into `state_root`
2. you approve or edit drafts here
3. `approved-queue.json` becomes the automation-facing queue
4. queue processing opens X in `review` mode first, then `post` mode when you are ready

## Install

```powershell
npm install
npx playwright install chromium
```

Create `local.settings.json` from the example and point it at your state root:

```json
{
  "state_root": "D:\\codex-sns-state"
}
```

## State Layout

`state_root` stores operational data outside the repo:

- `drafts/draft-YYYYMMDD-001.json`
- `drafts/index.md`
- `approved-queue.json`
- `logs/`
- `review-results/`

## Draft Commands

Create a sample draft:

```powershell
npm run draft:create:sample
```

Rebuild the human-readable draft ledger:

```powershell
npm run draft:index
```

Approve one draft:

```powershell
node src/cli.js draft-approve --draft-id draft-20260525-001
```

Reapprove a `needs_review` draft:

```powershell
node src/cli.js draft-reapprove --draft-id draft-20260525-001
```

Discard a draft:

```powershell
node src/cli.js draft-discard --draft-id draft-20260525-001
```

Update a draft in place:

```powershell
node src/cli.js draft-update --draft-id draft-20260525-001 --post-text "Tighter version here"
```

If you update an `approved` draft, it goes back to `draft` and leaves the queue until you approve it again.

Duplicate a posted or older draft into a fresh draft:

```powershell
node src/cli.js draft-duplicate --draft-id draft-20260525-001
```

Show the automation-facing queue:

```powershell
npm run queue:show
```

## Browser Session Commands

If X blocks login in automated Chromium, use your normal Google Chrome instead.

1. Start Chrome debug mode:

```powershell
npm run chrome:open
```

2. Check that the debug port is alive:

```powershell
npm run chrome:check
```

3. In that Chrome window, log into X manually.

## Queue Processing

Process the first approved draft that still needs review:

```powershell
npm run queue:review
```

`queue:review`:

- opens the first unreviewed approved draft
- inserts the text into X
- captures evidence under `state_root/review-results`
- keeps the draft in the queue
- marks `last_review_result = ok`

Process the first approved draft as a real post:

```powershell
npm run queue:post
```

`queue:post`:

- opens the first approved draft
- submits it through the X home composer
- marks the draft `posted`
- removes it from `approved-queue.json`

If queue processing fails:

- the draft becomes `needs_review`
- it is removed from `approved-queue.json`
- the latest error is saved on the draft JSON

If the queue is empty, processing exits with `status: "no_op"`.

## Automation

The safest first automation is `review`, not `post`.

Automation prerequisites:

- `local.settings.json` exists in this repo and points at the shared `state_root`
- Chrome debug mode is available on `http://127.0.0.1:9222`
- that Chrome session is already logged into X

The command intended for Codex automation is:

```powershell
npm run automation:review
```

This is currently the same runner as `queue:review`, but the dedicated alias keeps the automation path explicit.

Only move to automated posting after you have seen stable review runs on the real account. When that time comes, the companion command is:

```powershell
npm run automation:post
```

## Direct Review And Post Commands

These are still available for one-off queue item JSON files:

```powershell
npm run review:chrome
npm run post:chrome
```

`post:chrome` uses `https://x.com/home` because the home composer proved more reliable for actual submit than `compose/post` on this account.

## Queue Item Shape

Approved queue entries are references only:

```json
[
  {
    "draft_id": "draft-20260525-001",
    "approved_at": "2026-05-25T10:00:00.000Z",
    "channel": "x"
  }
]
```

Draft JSON is the source of truth:

```json
{
  "id": "draft-20260525-001",
  "status": "draft",
  "channel": "x",
  "created_at": "2026-05-25T09:00:00.000Z",
  "approved_at": null,
  "source_context": "Conversation about the X draft workflow.",
  "trigger_text": "これXにして",
  "post_text": "Codex made a draft automatically and it was honestly kind of amazing.",
  "notes": "",
  "last_reviewed_at": null,
  "last_review_result": null,
  "last_error": null,
  "posted_at": null
}
```

## Tests

```powershell
npm test
```

This runs:

- Node tests for draft creation, queue transitions, and Chrome debug checks
- Playwright tests for review and post behavior against the local fixture

## Notes

- Draft state is designed to live outside the repo so you can later move from local storage to Dropbox by changing only `state_root`.
- Use a persistent logged-in browser profile for X.
- If login is blocked in automated Chromium, prefer attaching to a user-opened Chrome session over CDP.
- If X UI changes, the adapter selectors may need updates.
