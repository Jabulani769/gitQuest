# GitQuest — Project Context

GitQuest is a browser-based, mission-driven game that teaches practical Git and GitHub skills through a realistic software-company simulation.

The player joins a fictional software company, works with simulated developer teammates, builds and maintains products, collaborates through GitHub-style workflows, and responds to engineering incidents. Learning is embedded in gameplay rather than delivered as long lessons or conventional quizzes.

## Product decisions already made

- **Platform:** Web.
- **Visual direction:** Hybrid — a realistic developer workspace combined with a technical operations / incident-response atmosphere.
- **World:** A realistic software company building and maintaining software products.
- **Teammates:** Simulated AI-controlled developers.
- **Career structure:** Continuous career progression combined with individual missions and operations.
- **Exploration:** Players may explore freely. Avoid rigid lesson gates.
- **Git environment:** Hybrid progression:
  1. Visual Git simulation for foundational concepts.
  2. Guided command interaction as confidence grows.
  3. Real Git in isolated environments for advanced practice.
- **Learning style:** Minimal text; learn through interaction, consequences, experimentation, discovery, and short contextual help.
- **Assessment:** Demonstrated competence, not quiz scores or mission completion alone.
- **Practice:** Separate persistent career projects from disposable sandbox projects.
- **Target outcome:** Approximately 80% practical working knowledge of commonly used Git and GitHub workflows. This is a product aspiration, not a claim that a fixed percentage of all Git functionality will be covered.

## Suggested reading order

All context documents live in [`docs/`](docs/):

1. `docs/01-product-vision.md`
2. `docs/02-game-design.md`
3. `docs/03-learning-and-assessment.md`
4. `docs/04-curriculum-and-missions.md`
5. `docs/05-first-mission-spec.md`
6. `docs/06-ux-and-visual-direction.md`
7. `docs/07-technical-architecture.md`
8. `docs/08-git-simulation-and-real-git.md`
9. `docs/09-team-simulation.md`
10. `docs/10-security-and-isolation.md`
11. `docs/11-mvp-and-delivery-roadmap.md`
12. `docs/12-decisions-and-open-questions.md`

## Development

The toolchain and the agent workflow are documented in [WORKFLOW.md](WORKFLOW.md).
Technical decisions live in [`docs/adr/`](docs/adr/).

```sh
npm install
npm run check   # typecheck + lint + tests
```

### Environment

Remote progress monitoring is optional for local play. Copy `.env.example` to
`.env.local` (gitignored) and fill in the two client-safe values:

```sh
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Only the publishable key belongs in the client. Never put the secret or
service-role key in the repo, `dist/`, or Vercel. Without these variables the
game runs local-only. See [docs/14-progress-backend.md](docs/14-progress-backend.md)
for the owner runbook and [docs/adr/0003-supabase-progress-backend.md](docs/adr/0003-supabase-progress-backend.md)
for the decision.

## Guidance for implementation agents

- Treat these documents as the current product context, not as permission to start coding immediately.
- Inspect the existing repository before proposing or changing architecture.
- Preserve the product decisions above unless the user explicitly changes them.
- Do not silently invent missing requirements. Record assumptions and open questions.
- Prefer small, testable, documented increments.
- Do not stage, commit, reset, clean, stash, restore, or otherwise alter Git history unless explicitly asked by the user.
- Avoid unnecessary walls of text in the game itself. The project documentation can be detailed; the player experience must remain concise and interactive.
- Keep simulation rules consistent across visual interactions, guided terminal interactions, and real-Git missions.
- Distinguish implemented functionality from proposed functionality in all reports.
