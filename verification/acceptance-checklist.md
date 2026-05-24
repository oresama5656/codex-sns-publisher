# Acceptance Checklist

This file is the mandatory completion gate for publisher work.

## Do Not Mark Work Complete If

- the requested mode cannot be executed locally
- any relevant test fails
- review mode does not save evidence artifacts
- queue input behavior is unverified
- a browser check was required but no screenshot was captured
- the final report is missing `Confirmed`, `Unverified`, `Residual Risks`, or `Evidence`

## Required Workflow

1. Restate the request as:
   - `Objective`
   - `Deliverables`
   - `Constraints`
   - `Acceptance`
2. Read the relevant local files before making assumptions.
3. Prefer the smallest safe change that satisfies the request.
4. Run verification automatically when it is safe.
5. If verification fails, loop back to implementation automatically.

## Required Verification

### For Browser Automation

- run the relevant command
- capture `PASS/FAIL`
- record the exact command used
- save screenshots when the browser reaches the target interaction point
- retain meaningful logs

## Human Approval Boundaries

Stop and ask before:

- real posting to external services
- changing credentials or login secrets
- pushing to a remote
- destructive file or data actions outside normal repo edits

## Final Report Format

### Confirmed

List only what was actually verified.

### Unverified

List every remaining unknown explicitly. If nothing remains, write `None`.

### Residual Risks

List realistic remaining risks after the completed checks. If none are meaningful, write `None`.

### Evidence

Include concrete evidence only:

- screenshots
- `PASS/FAIL`
- logs
- commands
- file paths
