---
name: flowlab-simulation-review
description: Review FlowLab discrete-event simulation changes and model validation. Use for horizons, event ties, queues, resources, censoring, replication statistics, or seed reproducibility. Skip for visual-only changes and routine API plumbing unrelated to simulation behavior.
---

# Review FlowLab simulations

Use the model, expected run scope, and affected code or result as inputs. Check `docs/SIMULATION_SPEC.md` and `docs/API_CONTRACTS.md` when available. If the contract is ambiguous or the run cannot be reproduced, report the ambiguity and the specific evidence needed.

1. **Resolve boundaries.** Write the observation window as `[0, H)` before calculating anything. Step through a tiny deterministic process and resolve same-time arrivals, completions and handoffs into stable states. Include an event exactly at `H` in at least one regression case.
2. **Reconcile entities.** Check admitted = completed + pending at the boundary. Pending includes waiting and in service. Whole-system wait and time use completed entities and return `null` when the denominator is zero. For cross-replication time means, pool completed entities using cohort sizes.
3. **Integrate occupancies.** For each state interval, multiply queue length and busy servers by its duration. Include idle intervals and the tail up to `H`. Normalize queue area by `H` and busy area by `capacity × H`. Derive peak from states on positive-duration intervals. Compute throughput as `60 × completed / H`.
4. **Verify replications.** Use sample standard deviation for between-run throughput (`null` with fewer than two runs). Distinguish its units and interpretation from a confidence interval. Check identical requests and seeds reproduce results in the same pinned environment. Include a multi-server, zero-arrival or saturated case when relevant.
5. **Test validation.** Probe the model contract where the changed behavior has impact. Check duplicate IDs, series topology, finite positive durations, integer capacities and bounded event work. Use the same contract for manually configured and AI-proposed models.

Report the affected metric or invariant, a minimal input, the expected and observed results, and the verification performed. Distinguish a hand-derived expectation from an observed run. If execution is unavailable, provide the test and mark the outcome pending. Keep stochastic or analytical steady-state comparisons scoped to their assumptions and transient effects.
