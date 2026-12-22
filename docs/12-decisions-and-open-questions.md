# 12 — Decisions and Open Questions

## 1. Confirmed product decisions

| ID | Decision | Status |
|---|---|---|
| D-01 | Browser-based web game | Confirmed |
| D-02 | Hybrid realistic developer workspace and technical operations visual direction | Confirmed |
| D-03 | Realistic software-company setting | Confirmed |
| D-04 | Simulated AI-controlled teammates initially | Confirmed |
| D-05 | Continuous career combined with individual missions | Confirmed |
| D-06 | Players can explore freely | Confirmed |
| D-07 | Hybrid Git environment: visual simulation, guided commands, then real Git | Confirmed |
| D-08 | Player identity/profile before entering company | Confirmed |
| D-09 | Low-text, gameplay-first learning | Confirmed |
| D-10 | Demonstrated competence rather than quiz/completion-only assessment | Confirmed |
| D-11 | Persistent career projects and disposable sandbox | Proposed direction; validate in detailed design |

## 2. Working assumptions

These are reasonable starting assumptions, not immutable requirements:
- Working title is GitQuest.
- Fictional company is Northstar Labs.
- First product is Pulse.
- First team lead is Maya.
- Desktop/laptop is the initial optimized viewport.
- The initial team is simulated rather than multiplayer.
- The first mission takes approximately 8–12 minutes.
- The first curriculum draft contains 30 core missions.

## 3. Open product questions

Resolve these during design and prototyping:
- Final product name and visual identity.
- Account model: guest play, account required, or guest-to-account upgrade.
- Exact profile customization and avatar art direction.
- Whether player identity is purely cosmetic or affects dialogue.
- Exact career titles and narrative arc.
- Whether players can skip missions entirely or only explore them out of order.
- How mission recommendations appear without restricting freedom.
- How much code editing is needed versus simplified project tasks.
- Whether the player can import a personal repository in a later version.
- Whether GitHub OAuth or real GitHub integration is ever required.
- Exact real-Git sandbox isolation technology.
- Whether AI dialogue is generated live or primarily scripted.
- Accessibility and localization priorities.
- Monetization, if any.

## 4. Open technical questions

Do not decide these without inspecting the eventual repository and validating requirements. Items already decided are marked as such and are not open:
- Frontend framework - decided: Svelte 5 + Vite (ADR 0002).
- Backend framework - decided: Supabase (managed Postgres + Auth) for progress monitoring (ADR 0003).
- Database - decided: Supabase Postgres (ADR 0003).
- Authentication provider - decided: Supabase anonymous sign-in for the MVP (ADR 0003).
- Hosting and deployment - decided: Vercel (https://gitkwest.vercel.app).
- Job/worker infrastructure.
- Real-Git sandbox technology.
- Terminal implementation.
- Code editor component.
- AI provider and orchestration.
- Analytics and telemetry.

## 5. Product risks

### Risk: Game becomes a course
Mitigation: prototype mission gameplay and test whether players can learn without reading long explanations.

### Risk: Visual Git teaches incorrect concepts
Mitigation: shared domain engine and semantic tests.

### Risk: Players complete missions without learning
Mitigation: track independent application and transfer.

### Risk: AI teammates behave unpredictably
Mitigation: bounded action schemas, deterministic scenarios, and validated state transitions.

### Risk: Real terminal introduces security exposure
Mitigation: isolated disposable execution environments and a security review gate.

### Risk: Scope becomes too large
Mitigation: ship a vertical slice before expanding to all missions.

### Risk: Open exploration becomes overwhelming
Mitigation: clear recommendations and contextual guidance without hard locks.

## 6. Change control

When a product decision changes:
1. Update this decision log.
2. Update all affected documents.
3. Record why the decision changed.
4. Identify implementation and migration implications.
5. Do not leave contradictory requirements across documents.
