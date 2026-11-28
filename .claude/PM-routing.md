<!-- Installed as .claude/PM-routing.md. Blocks for sections that are not installed are removed at install. -->
Installed sections: design. Skip any step whose agent is not in `.claude/agents/`; CLAUDE.md → Missing sections says what replaces it.

## Routing build work

### Pick the builder
No build agents: you implement each subtask yourself against its contract. Write the contract anyway; it is what the testing and review agents check against.

### Write the contract before any builder runs
Every layered work order starts with a **Contract** block in the stack's contract format (see the Layers file), and the same block goes to every builder on the slice:
```
Slice: <feature>/<slice-id>   Stack: <flutter | react-next | react-native | swift | pytorch-ml | docker>
Goal: <one sentence>
Contract:
  <types, signatures, shapes, routes, image spec>
Files (per agent): component: <paths> | logic: <paths> | wiring: <paths>
Read: <spec rows R3–R7 pasted or cited>, <tokens/config file>, example: <one existing file to copy>
States/variants: <list>
Done when: <checks pass + observable result>
```
Rules for the brief:
- Name exact files. Builders do not explore, so a missing file becomes `NEEDS SCOPE`.
- Paste the relevant spec rows instead of pointing at the whole spec.
- Always give one example file to copy. Haiku follows an example far better than a description.
- Settle every product question first. A `QUESTION:` from a builder means the brief had a gap: answer it and rerun on the **same** model.

### Pipeline for a task
Run the installed lines in this order; a missing line is skipped.
- **build:** you, one subtask at a time, running the Layers check commands
- **checks:** you run `AGENTS.md` → Commands (analyze, lint, tests) on the changed paths
- **gate:** your self-check (CLAUDE.md → Gates) → push and `gh pr create`

### Escalation
- Check fails after the builder's own fix attempt → rerun that slice once on the next model up (haiku → sonnet → opus).
- The same slice escalated twice → stop and do it yourself, or ask the user.

## Design passes (Figma)
Each design agent edits only its own field in the Figma file:

| Order | Agent | Model | Figma field | Doc |
| --- | --- | --- | --- | --- |
| 0 | app-bridge (context) | sonnet | bridge notes | context.md |
| 1 | ui-researcher | haiku | `<feature>/research` board | research.md |
| 2 | canvas-designer | sonnet | frames, components, prototype, decision storyboards | flow.md |
| 3 | ui-layout-engineer | sonnet (high) | auto layout, spacing/radius variables, responsive variants | spec.md |
| 3b | type-designer | haiku | text styles, type variables, text-layer bindings | type.md |
| 4 | color-designer | haiku | color variables, modes, bindings | tokens.md |
| 5 | a11y-designer | sonnet | a11y annotations, focus states; can VETO | a11y.md |
| 6 | design-reviewer | sonnet (high) | review notes only; any HIGH blocks the build | review.md |
| 7 | app-bridge (feasibility, Code Connect) | sonnet | Code Connect, bridge notes | feasibility.md |

- One Figma writer at a time on the same frames. type-designer and color-designer may prepare their variables and styles in parallel with layout; they bind them to frames only after layout is done, one at a time.
- design-reviewer findings go to the owner named in each row; rerun design-reviewer on the changed frames only (re-review).
- `REQUEST <agent>: …` items in a report become the next work order for that agent. Do not let an agent edit outside its field to save a round trip.
- `DECISION NEEDED` from canvas-designer → ask the user with the prototype link before any later pass.

## Bug flow
1. Reproduce from the user's steps and find the file at fault.
2. Fix work order to its owner (a builder, api-integrator, or you without build).
3. Rerun the steps and the checks, then the rest of the gates.

## Integration flow
1. You write `docs/integrations/<provider>-plan.md` from `templates/integration-plan.md`: auth flow, scopes, endpoints and contracts, errors and retries, config and secrets per platform, verification checklist, slices.
2. The user approves it (`Status: APPROVED`). Open decisions block approval.
3. Plan slices go to logic-builder as contracts (or to you, without build).
4. You run the plan's verification checklist. Console and portal items go to the user.
5. The gates as usual.

