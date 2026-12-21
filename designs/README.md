# Designs

UI design assets for GitQuest. Files were renamed from the designer's original labels
(`1 · Profile Setup.png`, etc.) to stable kebab-case names so agents can reference them
in prompts and docs without quoting issues.

## Structure

```
designs/
├── theme-colors.xlsx          # colour tokens (light vs dark theme)
└── mvp/
    ├── desktop/               # desktop layouts, MVP screens
    └── mobile/                # mobile layouts, MVP screens
```

## MVP screen assets

| Screen | File | Notes |
| --- | --- | --- |
| S1 Profile Setup | `s1-profile-setup.png` | default state |
| S1 Profile Setup | `s1b-invalid-name.png` | validation error state |
| S2 Headquarters | `s2-headquarters.png` | |
| S3 Mission Briefing | `s3-mission-briefing.png` | |
| S4 Project Workspace | `s4-project-workspace.png` | |
| S4 Project Workspace | `s4b-command-error.png` | terminal error state |
| S5 Mission Debrief | `s5-mission-debrief.png` | success |
| S5 Mission Debrief | `s5b-failure-retry.png` | failure with retry |

## Rules for implementation agents

- Designs are the visual source of truth for layout, spacing, and colour; the domain in
  `src/git/` remains the behavioural source of truth.
- Use the tokens from `theme-colors.xlsx`; do not hardcode new colours.
- If a design is ambiguous or missing a state, record the assumption instead of inventing
  silently (see `WORKFLOW.md`).
