# Issue tracker: Local Markdown

- Issues: `.scratch/<feature>/issues/<NN>-<slug>.md`
- Specifications: `docs/prd/PRD-<NNN>-<slug>.md`
- Number tickets sequentially per feature, starting at 01.
- Record dependencies using `**Blocked by:**`.
- Record state using `**Status:**`.
- Append dated comments under `## Comments`.
- Keep issues under Git version control.

## Publishing and retrieving tickets

Create or read local Markdown files. Do not publish to GitHub Issues.

## Completion

Verify acceptance criteria before setting `resolved`.
Document evidence, limitations and remaining blockers.
A completed investigation does not imply a positive result.

## Wayfinding

Store maps in `.scratch/<feature>/map.md`.
Select the first open, unblocked, unclaimed ticket by number.
Respect conditional dependencies and required positive evidence.
Use `claimed` and `resolved` for execution states.
