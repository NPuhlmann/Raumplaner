# Issue tracker: GitHub Issues

Issues and specs for this repo live on GitHub: `NPuhlmann/Raumplaner` (CLI: `gh`).

## Conventions

- One issue per ticket; publish in dependency order (blockers first) so blocking edges reference real issue numbers
- Blocking: use GitHub's native blocking relationship where available (`gh issue develop`/sub-issues); otherwise list the blocking issues under a `## Blocked by` section in the issue body
- Triage state is the `ready-for-agent` / `needs-triage` / `ready-for-human` label (see `triage-labels.md`)
- Specs and design docs stay in `.scratch/<feature-slug>/` as markdown; the tickets themselves are GitHub issues
- Comments and conversation history live in the issue thread

## When a skill says "publish to the issue tracker"

Create one GitHub issue per ticket via `gh issue create`, in dependency order, with the `ready-for-agent` label unless instructed otherwise.

## When a skill says "fetch the relevant ticket"

`gh issue view <number>` (or the issue URL the user passes).

## Wayfinding operations

Used by `/wayfinder`.

- **Map**: a spec/effort doc in `.scratch/<effort>/map.md` (the Notes / Decisions-so-far / Fog body); each child ticket is a GitHub issue linked from the map
- **Child ticket**: a GitHub issue with the question in the body. A `Type:` label or line records the ticket type (`research`/`prototype`/`grilling`/`task`); open/closed records `claimed`/`resolved`
- **Blocking**: native blocking links, else a `Blocked by:` section listing issue numbers. An issue is unblocked when every issue it lists is closed
- **Frontier**: `gh issue list --state open --label ready-for-agent`, filtered to issues whose blockers are all closed; lowest number wins
- **Claim**: assign the issue (or a `claimed` comment) before starting work
- **Resolve**: close the issue with the answer summarized under a `## Answer` heading, then append a context pointer (gist + link) to the map's Decisions-so-far in `map.md`