# Subagent splitting (3–10 per task, worktrees, kanban pred vs actual)

- Coordinator: plan, integrate, verify, merge gate (CI green), docs/kanban.
- Parallel streams per milestone, e.g. M1: IR schema+validator | renderer 2D | renderer 3D/Three | templates library | slider/orbit UI | golden-frame tests.
- M2: provider adapters | streaming/repair | chat UI | keychain/BYOK | eval harness (20 prompts).
- Research spikes as separate agents with hypothesis+timebox; benchmark agent owns OPTIMIZATION targets.
- Security agent reviews sandbox + BYOK + CSP before any Python execution ships.
- Each stream: own worktree/branch, logical commits, tests, evidence; coordinator merges sequentially, full check+e2e before merge.
