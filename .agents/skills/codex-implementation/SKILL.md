---
name: codex-implementation
description: Ask Codex CLI (gpt-6.3-astra at high reasoning effort, low for easy mechanical changes) to implement scoped code changes in the current repository, then have Claude inspect the resulting diff and verification. This is how the Codex model is invoked for implementation work. Use only when the user explicitly asks to delegate implementation to Codex/gpt-6.3-astra; by default implementation goes to Claude agents and gpt-6.3-astra cross-checks.
---

Delegate a **bounded** implementation task to the Codex CLI (gpt-6.3-astra at `high` reasoning, explicitly selected below), then bring the diff
back for Claude to review and verify. Claude remains responsible for scoping the task,
reviewing the diff, running or checking verification, and explaining the final result. Do not
let Codex commit, push, deploy, or edit global config. Codex output is **evidence, not
authority**.

## Shared invocation rules

- Locate the binary with the PATH-then-pnpm fallback and always call it via `"$CODEX"`:
  ```bash
  CODEX="$(command -v codex || echo "$HOME/Library/pnpm/bin/codex")"
  ```
  Both `~/.local/bin/codex` (standalone, first on PATH) and the pnpm global must be
  a codex-cli that knows gpt-6.3-astra (0.177.3 works; 0.169.0 does not).
- If the CLI reports `"requires a newer version of Codex"` or `"model is not supported"`,
  upgrade with `codex update` (standalone) and `pnpm add -g @openai/codex@<latest version>`
  (pnpm may hold back the newest release unless you name it), then retry.
- Codex runs can exceed the Bash tool's 10-minute timeout. Either pass an explicit longer
  `timeout` to the Bash tool, or run the command in the background and poll for `$REPORT`.
- If `codex` is not installed or the command fails, report the error and offer to do the
  implementation directly with Claude.
- Codex output is evidence. Inspect the diff and verify before telling the user it's done.

## Workflow

1. **Pin current state** — `git status --short`. Note any user changes already present so
   they can be preserved and distinguished from Codex's edits.
2. **Define scope** — the files/behavior to change, files to avoid, constraints, and the
   verification commands. Keep it bounded; split multi-part work into separate Codex runs or
   ask the user which scope to do first.
3. **Set up the artifact directory** and write a self-contained prompt:
   ```bash
   ARTIFACT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/codex-implementation.XXXXXX")"
   REPORT="$ARTIFACT_DIR/report.md"
   PROMPT="$ARTIFACT_DIR/prompt.md"
   ```
4. **Run with repo write access:**
   ```bash
   "$CODEX" exec \
     -m gpt-6.3-astra -c 'model_reasoning_effort="high"' \
     -C "$PWD" \
     --add-dir "$ARTIFACT_DIR" \
     -s workspace-write \
     -o "$REPORT" \
     "$(cat "$PROMPT")"
   ```
   Effort: `high` is the default. Swap in `-c 'model_reasoning_effort="low"'` only for an easy
   mechanical change that touches no security, auth, tenancy, money or data code.
   Use `-s workspace-write` by default. Use `-s danger-full-access` only when the task truly
   needs machine-level access (app launch, simulators, package-manager global state).
5. **Inspect** `git status` and `git diff` after Codex exits.
6. **Verify yourself** with the cheapest reliable checks: `pnpm lint`, focused `pnpm test`
   commands, and `pnpm build` when warranted. Never trust the exit code of `cmd | tail`
   (pipefail gotcha) — a masked failure can look green.
7. **Report** what Codex changed, what Claude verified, and remaining risks.

## Prompt requirements — tell Codex

- Exact goal + acceptance criteria.
- Repo path and branch context.
- Which existing patterns/files/tests to inspect first.
- Files/behavior that must NOT change; preserve unrelated user changes.
- Must not commit, push, deploy, or edit global config.
- Which verification commands to run (or why any were skipped).
- Write a concise final report: files changed, verification results, unresolved questions.

## Repo-specific constraints to inject into every prompt

- **pnpm only** — never npm/yarn.
- Respect the **layered architecture** (components → hooks → fn → data-access → db); `fn/`
  files have `"use server"` + Zod validation; every `data-access/` function calls an auth
  guard.
- **Never read or edit `.env*` files**; never log PII (log IDs, not emails/names).
- **kebab-case** file names; **no file may exceed 1000 lines**.
- **Never touch `main`** or create commits.

## Example Prompt

```text
Repository: /Users/kenji/Dropbox/Maji/20 OGCR/ogcr (branch: <current>)
Artifact directory: <ARTIFACT_DIR> (write your report to report.md here)

Goal: <one-sentence goal>.

Acceptance criteria:
- <observable behavior 1>
- <observable behavior 2>

Constraints:
- pnpm only; follow the layered architecture (components → hooks → fn → data-access → db).
- fn/ files use "use server" + Zod; every data-access function calls an auth guard.
- Do not read or edit .env* files; do not log PII; kebab-case files; no file over 1000 lines.
- Do not commit, push, deploy, edit global config, or touch main.
- Follow existing patterns in <reference files>; do not change <files to avoid>.

Verification: run `pnpm lint` and the relevant focused tests; run `pnpm build` if relevant.

Report format: files changed, verification results, and any unresolved questions.
```

## Review After Codex

- Always inspect the diff before telling the user it's done.
- Revert only Codex-created mistakes, and only when you're sure they aren't user changes.
- If Codex leaves the repo worse or touches unrelated files, **stop and report** with a diff
  summary rather than papering over it.
