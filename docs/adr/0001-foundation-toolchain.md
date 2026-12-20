# ADR 0001 - Foundation toolchain

- **Status:** Accepted for Phase 0 (2026-12-20)
- **Deciders:** project owner + implementation agent
- **Related:** docs/07-technical-architecture.md, docs/11-mvp-and-delivery-roadmap.md, docs/12-decisions-and-open-questions.md

## Context

The repository started empty except for product context documents. docs/07 requires an
architecture decision record for major choices and forbids selecting frameworks without
repository inspection and a separate technical decision. docs/11 starts with a Phase 0
technical spike focused on the simulated Git domain. Work will be driven mostly by AI
agents, so the toolchain must give fast, unambiguous feedback in one command.

## Decision

- **Language:** TypeScript (strict) - one language for domain and UI, and types catch
  Git-semantics mistakes early.
- **Runtime:** Node.js 26 with npm (`.nvmrc` pins it).
- **Test runner:** Vitest - TS-native, fast, watch mode, V8 coverage.
- **Lint + format:** Biome - a single fast tool and one command for both.
- **CI:** GitHub Actions running `npm run check` on pushes and pull requests.
- **Repository layout:** `src/git/` pure domain; `tests/` for integration and e2e;
  `docs/` for context; ADRs under `docs/adr/`.

## Explicitly deferred

UI framework, backend framework, database, authentication, hosting, terminal component,
code editor, AI provider, and real-Git sandbox technology remain open
(docs/12 section 4). Choose them only when a vertical slice needs them, each with its own ADR.

## Consequences

- Agents get one gate (`npm run check`) and fast feedback.
- No product framework is locked in during Phase 0.
- Adding a UI later means adding its dependencies and ADR, not rewriting the domain.
- The domain stays framework-free and portable.

## Alternatives considered

- **JavaScript only:** faster start, but weaker guarantees for Git state transitions.
- **Jest:** mature, but heavier configuration and slower TS iteration than Vitest.
- **ESLint + Prettier:** two tools, two configs, slower than Biomes single pass.
