---
name: tla-audit
description: Finds explicit and implicit state machines in a real codebase, model-checks their invariants with TLC (TLA+) in a temporary workspace, and confirms every counterexample with a real runtime repro before reporting. Use when the user asks to audit state machines, find hidden lifecycle/concurrency/race bugs, model-check a codebase with TLA+, or hunt illegal state combinations — trigger on 状态机审计, 隐式状态机, TLA+检查, 模型检测, 跑一遍TLA, "state machine audit", "implicit state machines", "TLA+", "model check".
---

# TLA+ State Machine Audit

Expose illegal state combinations, lost updates, stale-callback races, and lifecycle deadlocks by turning a codebase's **implicit state machines** into faithful finite-state TLA+ models, running the **TLC** model checker exhaustively, and proving every surviving counterexample against real code.

Read-only by default. Leave the target repository untouched; put all `.tla`/`.cfg` files, `tla2tools.jar`, and repro scripts under `/tmp/tla-audit-<slug>/` and delete that scratch directory when finished. Treat TLA+ as a disposable lens — verified bugs become ordinary regression tests when fixed, not long-lived specs that drift from code.

**Scope boundary (TLA+ vs. informal proof)**: Use TLA+ for multi-actor, async, or multi-process state interleavings (races, lost updates, stale callbacks, crash/abort windows) where state combinations exceed intuition. For single-threaded logic, validators, parsers, permission gates, or arithmetic/type invariants, prefer a direct informal correctness proof + minimal PoC (state the invariant and required lemmas, then turn any assumption the code fails to discharge into a concrete counterexample) instead of forcing the logic into a finite-state model.

## Workflow

### Step 1: Inventory Every State Machine
Scan real source files for both **explicit** machines (enums, `status`/`state` columns, transition tables) and **implicit** machines (clusters of mutable booleans, nullable handles, in-flight flags, timers, caches, two-phase files/receipts, cross-process locks, cancel/abort/cleanup latches).

Prioritize cross-module async and multi-process state — that is where real bugs hide. Single-file explicit machines with clear guards are low-risk; note them as clean instead of modeling everything.

**Done when**: Every discovered machine is listed with its state variables (`file:line`), transitions, and risk rank, and the top 2–5 high-risk machines are selected for modeling.

### Step 2: Model the Top Machines Faithfully in TLA+
For each selected machine, write one `.tla` + `.cfg` pair in `/tmp/tla-audit-<slug>/`.

- **Model the code, not the intention**: Include missing guards, non-atomic gaps across `await` boundaries, stale event callbacks, crash/abort windows, and flags forgotten on error paths. Annotate each variable and action with its exact `file:line`.
- **Keep state spaces tight**: Use small finite bounds (2–3 actors, IDs, or epochs; bounded counters `<= 3`) so TLC finishes in seconds.
- **State sharp invariants**: Encode safety properties (mutual exclusion, no stale handle clobbering a live handle, no stale hash committed, no lost committed data) and progress checks (no permanent self-disabling timer, no crash deadlock).
- **Do not let modeling delay a known bug**: If reading the code during Step 1 or Step 2 already exposes a concrete logic flaw, stop modeling and immediately run a minimal runtime repro against the real code rather than forcing an already-spotted bug through TLA+ first.

For Java/TLC setup, minimal `.tla`/`.cfg` templates, and bounding tips, read [`references/tlc-setup.md`](references/tlc-setup.md).

**Done when**: Every selected machine has a `.tla` and `.cfg` with explicit `INVARIANT` entries and `file:line` provenance on every action.

### Step 3: Exhaustively Check With TLC
Run real TLC (`tlc2.TLC`) on every model. When TLC reports a counterexample:

1. Walk the shortest trace line-by-line against real source code.
2. If real code actually guards a transition the model allowed, tighten the model and re-run — do not report modeling artifacts.
3. If the trace matches real code, keep it for Step 4.

If Java or `tla2tools.jar` cannot run in the environment, state upfront that results are **static-only (unverified by TLC)** and never present manual trace analysis as model-checked.

**Done when**: Every modeled machine records either `0 errors` (with states explored) or a code-faithful shortest counterexample trace.

### Step 4: Ground-Truth Every Counterexample With a Real Repro
A TLC counterexample proves a flaw in the abstraction, not yet in the runtime. For every surviving trace, run a minimal standalone repro script in `/tmp/tla-audit-<slug>/` that executes the real target code path (without mutating the repo or external services) to observe the failure **red** and catch runtime behaviors the model abstracted away (such as interrupt thresholds, signal coalescing, or OS lock semantics).

Classify every finding strictly:

- **Confirmed bug**: TLC trace + observed **red** runtime repro.
- **Latent invariant violation**: Real code has the unguarded gap, currently masked by an incidental constant or caller pattern — name the exact condition that unmasks it.
- **Model-only**: Prevented by real runtime mechanics — drop from the bug list (mention briefly only if the discovery prevented a false alarm).

**Done when**: Every reported confirmed bug has observed **red** runtime evidence, and every latent violation names its masking condition.

### Step 5: Clean Up and Report
Remove `/tmp/tla-audit-<slug>/` (leaving `tla2tools.jar` cached in `/tmp` is fine if convenient, or remove all scratch files) and verify the target repo is unmodified (`git status`).

Structure the report directly around action:

1. **Verdict (1–2 lines)**: Total machines inventoried, models checked by TLC, confirmed bugs, and latent risks.
2. **State Machine Inventory**: Explicit vs implicit machines found, which were checked, and which were skipped as clean.
3. **Confirmed Bugs** (ranked by severity): `file:line`, shortest TLC counterexample path, observed **red** repro output, and root-cause fix direction.
4. **Latent Violations** (if any): Exact code gap, what masks it today, and when it triggers.
5. **Next Step**: Offer to convert each confirmed bug into a permanent regression test (`red -> fix -> green`) without checking `.tla` specs into the repo.