# Sandboxing Python renderer — yes, default-deny

Threat model: adversary ≠ user; it's prompt-injected input, malicious shared artifact/template, destructive LLM code. Unsandboxed = full user privileges: BYOK key, SSH keys, documents, LAN. Hosted: hostile multi-tenant (escape, metadata SSRF, mining, egress, exhaustion).

Rules always: separate process/worker, never in main process; no API keys/inherited env; no network by default; ephemeral scratch dir; bounded input/output; CPU/wall/memory/file/FD/process limits; kill whole tree; bytes/arrays exchange only (no pickle/live objects); defensive image decode. AST/import allowlists = defense-in-depth, NOT a boundary.

Tiers:
1. **Core path needs no sandbox**: JSON IR renderer executes no arbitrary code (restricted expression AST only).
2. **Default Python**: Pyodide/WASM in isolated worker (no host bridges/ctypes), if packages fit.
3. **Native Python/Manim sidecar**: bubblewrap Linux (`--unshare-all --clearenv`, ro binds, seccomp, rlimits) · macOS App Sandbox/Seatbelt helper (deprecated API behind adapter) · Windows AppContainer/LPAC + Job Object. Sandbox failure = fail closed or explicit unsandboxed consent, never silent fallback.
4. **Hosted**: Firecracker microVM per run; gVisor next; hardened Docker only low-risk/single-tenant. Egress deny, metadata block, quotas, audit.
Docker locally: optional power-user only, never required, never mount socket.
