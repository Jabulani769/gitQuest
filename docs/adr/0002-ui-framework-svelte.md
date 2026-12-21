# ADR 0002 - UI framework: Svelte

- **Status:** Accepted (2026-12-20)
- **Deciders:** project owner + implementation agent
- **Related:** docs/06-ux-and-visual-direction.md, docs/07-technical-architecture.md, docs/12-decisions-and-open-questions.md, ADR 0001

## Context

The MVP needs a browser UI for a hybrid "realistic developer workspace / operations" look:
visual Git interactions, a simulated terminal, drag-and-drop with accessible alternatives,
and many small stateful surfaces. ADR 0001 deliberately deferred the UI framework, and
docs/12 lists it as an open technical question. The project owner selected Svelte.

## Decision

- **Framework:** Svelte 5 (runes) with Vite and TypeScript, as a single-page app.
- **Styling:** plain CSS with design tokens; no component library initially.
- **Layout:** `src/ui/screens/` for routable screens, `src/components/` for shared widgets,
  `src/git/` stays a framework-free domain.
- **Testing:** Vitest + Testing Library for components (jsdom), Playwright for end-to-end later.
- **Gate:** `svelte-check` joins `npm run check` once the first Svelte files exist.

## Deferred

Terminal component, code editor component, animation library, routing approach,
component library, and state-management conventions. Each gets decided when the
first screen needs it, with an ADR if it is a major choice.

## Consequences

- Small runtime and compiled output suit a game-like interface.
- The domain stays portable; Svelte only renders it.
- Svelte's ecosystem is smaller than React's, so some widgets (terminal, editor) must be
  wrapped or built.
- Agents must keep Git state in `src/git/`, never in Svelte stores or components.

## Alternatives considered

- **React:** largest ecosystem, but heavier runtime and more boilerplate for this use.
- **Vue:** solid middle ground; no clear advantage over Svelte for this project.
- **Solid:** excellent performance, much smaller ecosystem and community.
