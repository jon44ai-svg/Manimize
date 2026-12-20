# UI/UX references — Open WebUI + OpenCode (2026-12-19)

Jo, 2026-12-19 02:43 IST: "Try to improve uiux and chat interface. Clone
openwebui and opencode and use them as reference."

Clones live in `reference/` (gitignored, shallow): `reference/open-webui`
(github.com/open-webui/open-webui, **Open WebUI License** — custom,
branding-restricted, not MIT) and `reference/opencode`
(github.com/sst/opencode, **MIT**). Patterns only: no code, assets, or
copy were taken from either; everything below is reimplemented in
Manimize's own React/TypeScript.

## What we adopted / adapted

From Open WebUI (chat product patterns):
- Conversation sidebar/list with new-chat affordance at top; drawer on
  mobile, persistent sidebar on desktop. Titles derived from the first
  prompt / scene title.
- Model selector in the chat header (not buried in Settings), with the
  current provider/model always visible.
- Message actions on hover/tap: copy, retry/regenerate, edit-and-resend.
- Composer affordances: Enter to send, Shift+Enter newline, stop/cancel
  while generating, auto-scroll that respects the reader (jump-to-latest
  instead of forced pinning).
- Empty-state suggestion prompts as tappable chips.

From OpenCode (session/status patterns):
- Compact status line: model + token usage (+ cost when the provider
  reports it) always visible, per message and per session — the direct
  answer to Jo's "llm usage isn't counted" video bug.
- Tool/status activity collapsed into one expandable card per turn
  instead of repeated error/status bubbles cluttering history.
- Keyboard-first composer; elapsed timer while generating.
- Summary-first inspector: headline facts up front, raw detail collapsed.

## What we rejected

- Open WebUI's breadth (multi-user admin, RAG/workspace/file panels,
  plugin marketplaces): Manimize is single-user BYOK + scene stage; extra
  chrome is exactly what Jo rejected in earlier UI ("no-nonsense, quick
  classification, no decorative clutter").
- OpenCode's terminal/TUI density and code-diff surfaces: Manimize's
  artifact is a rendered scene, so the inline built-scene card (thumbnail
  + Open stage + export/share) replaces diff/tool cards.
- Any visual identity from either project.

## Mapping to Manimize

Chat = conversation list + header model selector + message stream with
collapsed turn-status cards + inline scene cards + composer with draft
persistence/cancel/elapsed. Stage stays the rendered scene with sliders
and export/share. Settings = grouped provider cards with test-connection
and a first-class decision-model card (TypeSafe Jev / OpenRouter System
One (Jev) / custom, one-tap "use my OpenRouter key", test-decision).
Inspector = summary first, decision log grouped per turn with top choice
+ probability, distributions and raw JSON collapsed.

## 2026-12-20 wave2 adopted/rejected
Adopted from Open WebUI: conversation search, pin/rename/duplicate/delete row menu, regenerate, temporary/incognito chat, slash commands, message ratings, model selector search/favorites/sort, provider enable/disable. Rejected: folders/tags/archive, multi-model side-by-side, RAG/file workspace, prompt library, chat sharing links, voice input, branching/fork, auto-title regeneration, admin search — breadth/chrome that does not fit a single-user BYOK scene app on phone.
