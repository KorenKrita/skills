# TLC Setup & Modeling Reference

Consult this reference during Steps 2–3 of `tla-audit` to run real TLC (`tla2tools.jar`) cleanly inside `/tmp`.

## 1. Locate Java and `tla2tools.jar`

Check Java first (Java 11+ required):

```bash
java -version
# If managed by mise and default Java is missing or incompatible:
mise exec java@21 -- java -version
```

Check for a cached `tla2tools.jar`; if absent, fetch the official release into `/tmp`:

```bash
JAR=/tmp/tla2tools.jar
if [ ! -f "$JAR" ]; then
  curl -fsSL -L -o "$JAR" \
    "https://github.com/tlaplus/tlaplus/releases/latest/download/tla2tools.jar"
fi
```

## 2. Run TLC

Run from the scratch workspace so TLC writes its `states/` directory inside `/tmp`, never inside the target repository:

```bash
cd /tmp/tla-audit-<slug>
java -XX:+UseParallelGC -cp /tmp/tla2tools.jar tlc2.TLC \
  -workers auto -cleanup -config Model.cfg Model.tla
```

Useful flags:
- `-cleanup`: removes TLC's temporary `states/` directory on exit.
- `-deadlock`: disable deadlock checking when modeling bounded finite runs that intentionally reach a terminal `done` state.
- `-depth N`: cap BFS depth only if an unbounded model explodes; prefer tightening variable domains instead.

## 3. Minimal Spec Skeleton

```tla
---- MODULE Example ----
EXTENDS Naturals

CONSTANTS MaxEpoch \* e.g. 2

VARIABLES state, inFlight, epoch

TypeOK ==
  /\ state \in {"idle", "running", "stopped"}
  /\ inFlight \in BOOLEAN
  /\ epoch \in 0..MaxEpoch

Init ==
  /\ state = "idle"
  /\ inFlight = FALSE
  /\ epoch = 0

\* src/service.ts:42-55
Start == ...

Next == Start \/ ...

SafetyInvariant == ...
====
```

Matching `Model.cfg`:

```cfg
CONSTANTS
  MaxEpoch = 2
INIT Init
NEXT Next
INVARIANTS
  TypeOK
  SafetyInvariant
```

## 4. Tight Bounding Guidelines

- Cap process/worker/epoch IDs to `1..2` (use `3` only for three-party races such as ABA or two waiters + one holder).
- Bound retry/tick counters to `0..2`.
- Model `await` gaps explicitly by splitting an async function into `OpStart` (before `await`) and `OpResume` (after `await`) with an explicit `inFlight` or per-actor `pc` variable.
- Model crashes/aborts as nondeterministic transitions that leave half-written files, pending flags, or stale callbacks intact.