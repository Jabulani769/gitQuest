# 06 — UX and Visual Direction

## 1. Visual direction

A hybrid visual identity:
- Realistic professional software-company workspace.
- Modern developer tooling.
- Technical operations / incident-response atmosphere.
- Dark-first interface is a reasonable initial direction, but theme preferences should remain an open design decision.
- Clear hierarchy, restrained colour, and purposeful motion.

Avoid:
- Childish cartoon worlds.
- Excessive neon/cyberpunk decoration.
- Constant badges, coins, stars, and pop-ups.
- Generic LMS/course dashboard patterns.
- Huge blocks of explanatory text.
- Too many panels visible at once.

## 2. Interface spaces

### Headquarters dashboard
A concise overview of:
- Player identity and current career role.
- Current company projects.
- Team activity.
- Available operations.
- Active incidents.
- Recent progress.

### Project workspace
A focused workbench with:
- File tree.
- Editor or simplified code-editing surface.
- Source-control panel.
- Commit/branch visualization.
- Preview when relevant.

### Git visualization
Use visual representations to make state understandable:
- Working directory changes.
- Staged changes.
- Commit nodes.
- Branch pointers.
- Merge paths.
- Divergence and conflict points.

Keep labels concise and make interactions discoverable.

### Terminal
A credible terminal interaction with:
- Command input.
- Output.
- Command history where useful.
- Clear error messages.
- Optional hints.
- Safe reset or recovery controls in practice environments.

### GitHub workspace
Simulated GitHub-style surfaces:
- Repository overview.
- Pull requests.
- Diff review.
- Review comments.
- Issues.
- Branches.
- Checks and release views.

Do not copy GitHub branding or imply the simulated service is the real GitHub product. Use familiar interaction patterns with original visual design.

## 3. Text and dialogue rules

The player experience must be low-text.

- Use short dialogue, not paragraphs.
- Put explanation next to the action it explains.
- Prefer visual cues and feedback.
- Make deeper explanations optional.
- Avoid showing several instructions at once.
- Do not use text-heavy mission briefings.
- Keep terminology accurate; concise must not mean misleading.

## 4. Motion and feedback

Use motion to communicate state:
- A staged change visibly enters the staging area.
- A commit appears in history.
- A branch pointer moves when switching branches.
- A merge visually joins histories.
- A conflict highlights competing edits.
- A successful push updates remote state.

Motion should be restrained, quick, skippable where appropriate, and respect reduced-motion preferences.

## 5. Accessibility

- Every drag action needs a click/tap alternative.
- Support keyboard navigation and visible focus.
- Do not communicate state using colour alone.
- Provide readable contrast and scalable text.
- Respect reduced-motion preferences.
- Ensure terminal input and output are screen-reader accessible.
- Avoid time pressure as the default difficulty mechanism.
- Make hints and help discoverable.

## 6. Responsive design

The primary target is web. Design desktop/laptop as the initial optimized experience because terminal, editor, and repository visualization need space. Still ensure core navigation and mission interactions adapt to smaller screens.

Do not assume a phone-sized screen can comfortably show a full desktop IDE layout. Define a deliberate compact layout rather than merely shrinking panels.
