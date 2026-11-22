# Issue Tracker

Issues are tracked using **GitHub Issues** on `mkhairulhan/gitcairn` (via `gh` CLI) with support for local scratchpads in `.scratch/<feature>/`.

## Primary Tracker: GitHub Issues

- **Repository**: `mkhairulhan/gitcairn`
- **CLI Tool**: `gh`
- **Commands**:
  - List issues: `gh issue list`
  - View issue: `gh issue view <number>`
  - Create issue: `gh issue create --title "<title>" --body "<body>" --label "<label>"`
  - Edit/Label issue: `gh issue edit <number> --add-label "<label>"`

## Local Scratchpad Tracker: `.scratch/`

- For solo, offline, or exploratory tasks, issues and tickets may also be authored as markdown files under `.scratch/<feature>/ticket-<id>.md`.
