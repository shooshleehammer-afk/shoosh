# LilMAD's HIVE — Adaptive Command Engine (ACE)

## Status
Candidate implementation. This is an orchestration contract and testable engine, not proof that live model adapters, Windows/Android workers, gateway authentication, memory persistence, or production execution are connected.

## Command model
- **LilMAD** remains Owner and final approval authority.
- **HIVE Captain** is the permanent operational coordinator.
- **Task Commander** is a temporary role assigned to any of the nine Mates for a specific build.
- **Command, Intelligence, Protection** are interchangeable operating chains. A task may use one, a sequence, or all three.
- **Independent Quality Inspector** is outside the command hierarchy and is not a Mate or officer. It cannot inspect its own work or work it authored.

## Two build modes
1. `runNineBuildChallenge`: runs a separate, isolated full-build attempt for each Mate. Each attempt receives its own isolation label and a sandbox-only execution boundary.
2. `runCollectiveBuild`: HIVE Captain coordinates all nine Mates while a selected Mate temporarily serves as Task Commander. The adapter receives the selected chain sequence and must return a build artifact for independent inspection.

## Chain selection
- Security, authentication, identity, permissions, pairing, privacy or incident tasks default to Protection → Intelligence.
- Research, investigation, comparison, legal, finance, source or evidence tasks default to Intelligence → Command.
- Other builds default to Command → Intelligence → Protection.
- A task may explicitly supply `chainSequence` with any valid sequence of the three chains.

## Safety boundaries
- The engine rejects Stable Master targets.
- Consequential actions require `approval.status === 'APPROVED'` and `approval.ownerVerified === true`.
- All adapters are instructed to remain `SANDBOX_ONLY`; this engine does not provide a production executor.
- Missing independent inspection produces HOLD / UNVERIFIED.
- The collective result is compared with the best individual score. It is not assumed to be better.

## Runtime integration still required
A trusted local gateway adapter must be implemented to connect the engine to real Mate/model sessions, enforce per-Mate isolation, bind Owner approval to the exact action and evidence, persist tamper-evident receipts, and expose authenticated job status to the UI. Until then, tests validate the orchestration contract only; live Mate execution remains UNVERIFIED.

## Test command
`node --test test/ace.test.js`
