# PLAYTEST — I6 facilitator guide (Mission 01)

Status: facilitation guide for owner's I6 playtesting (PLAN.md §I6). This kit is
documentation only — no gameplay changes. Findings from sessions lead to
**wording/timing fixes only**; anything needing a feature goes back to the owner
as a decision, not an in-session fix.

Companion: `docs/playtest-notes-template.md` — copy it once per participant.

---

## 1. Goal

Validate Mission 01 "First Commit" against docs/11 §4 (and the MVP proof points
in docs/11 §3):

- **Fun** — the player enjoys the experience without being prompted to read long text.
- **Understandable** — a new player can complete M01 without long reading.
- **Credible Git model** — visual actions behave like real Git (staging selects
  the next commit's snapshot; commit snapshots the index; clean tree after commit).
- **Visual → command transition** — the player connects the visual flow to
  `git status` in the terminal.
- Supporting: company setting engages; Maya is believable; progress saves/resumes.

**Target duration 8–12 minutes** from profile creation to debrief (docs/05
hypothesis). Timing is an observation, not a pass/fail grade: a fast finish with
no understanding is a worse result than a slow finish with correct predictions.

## 2. Who to recruit — three profiles (docs/11 §4)

Screen with three questions before the session; record answers on the notes sheet:

1. "Have you ever used Git before?" 2. "Which Git commands have you typed yourself?"
3. "How often do you use Git at work/study?" Also ask: "Have you played GitQuest
Mission 01 before?" — a prior player is not a naive test; note or reschedule.

Practical suggestion (not a requirement): 2–3 participants per profile in round
one, then fix wording/timing and retest the profiles that struggled. State which
round a session belongs to on the notes sheet.

| Profile | Who | What to watch for specifically |
|---|---|---|
| **A. Complete beginner** | Never used Git; may not know what a repository/commit is; basic computer confidence | Hesitation points and silent confusion; literal misreadings (does staging look like physically moving the file?); fear of the terminal; reading load — re-reads, asks you to read aloud, skips text and gets lost; whether Maya's one-line messages suffice |
| **B. Knows a few commands** | Has typed `status`/`add`/`commit` (often copied); shaky workflow confidence | Can they *predict* outputs instead of copying? Does the guided-chip `git status` feel like a bridge or a crutch? Do they expect terminal `add`/`commit` to work, and how do they react to the visual-first flow? Commit message purpose |
| **C. Regular Git user** | Uses Git weekly+; has opinions about the model | Credibility attacks: edit-after-stage (is the commit really the index snapshot?), unstage behaviour, exact `git status` wording, graph semantics. Agency frustration at guided flow vs. missing shortcuts. Any place the game teaches something *wrong* — log verbatim |

Watch the same core behaviours in everyone (§5); profiles change *where* you
expect trouble, not the checklist.

## 3. Session script

Total slot ~30 minutes: 5 setup/consent, 15–20 play, 5–10 post-task questions.

### 3.1 Neutral intro (say this, teach nothing)

> "Thanks for trying this. We're testing the game, not you — there are no wrong
> answers that count against you, and if the game is confusing, that's useful
> information about the game. Please keep talking out loud while you play:
> what you're looking at, what you expect to happen. I won't explain the controls
> or the game — if you get stuck, just keep thinking aloud; I'll only step in if
> we need to stop. Play until the game tells you you're finished, or say
> 'stop' any time."

Do **not** mention Git concepts, staging, commits, the terminal, expected
duration, or that timing is being measured beyond "we'll keep an eye on the clock."

### 3.2 Tasks (give nothing step-by-step)

1. **Main task (only instruction):** "Please play from the start. Your first task
   will come from the game itself." Then stay silent except for think-aloud
   prompts. Profile creation, HQ, briefing, workspace, debrief — all unprompted.
2. **Completion:** let the participant reach the debrief (or a stop condition).
   Note whether they ever used the in-game Hint button, a guided terminal chip,
   or typed commands — and when.
3. **Optional transfer probe (only after a completion, if time):** reset (§6),
   then: "Same task again — this time try to do as much as you can from the
   terminal instead of the buttons." Observe whether they can transfer the
   visual flow to `git add` / `git commit -m` / `git status` without teaching.
   Skip probe if the main run used heavy assistance.

### 3.3 Think-aloud prompts (neutral only)

- "Keep talking me through what you're expecting."
- "What are you looking at right now?"
- "You paused — what were you deciding between?"
- Never: "Did you notice…?", "What does staging do, right?", "Try the terminal."

### 3.4 What NOT to help with

- Do not explain any Git term, button, panel, or error message.
- Do not point at the correct file/button; do not read instructions aloud for them.
- Do not react to success/failure ("good", "oops") — note it silently instead.
- Do not rescue from recoverable mistakes (wrong file staged, empty commit,
  mistyped command): these are exactly what M01 is designed to surface. The
  in-game Hint button is theirs to use or ignore.
- If directly asked "how do I…?", answer only: "What do you think the game is
  suggesting?" — and log the question as a friction point.

### 3.5 When to stop

Stop the task (any one is enough) and move to post-task questions:

- Participant reaches the debrief (success stop), or
- ~20 minutes elapsed on the mission, or ~3 minutes with no progress despite
  neutral prompts, or
- Participant shows frustration/distress or asks to stop, or
- A blocking technical bug appears (log steps to reproduce + browser; if the
  DevTools console shows an error, copy it into the notes — do not fix live).

## 4. Timing log

Record elapsed time at each milestone (mm:ss from profile screen):

`profile submitted` → `entered HQ` → `entered workspace` → `heading edited` →
`staged` → `commit created` → `git status run` → `debrief reached`.

Target: profile → debrief within 8–12 min. Also log idle stretches >20 s and
where they happened — hesitation location matters more than the total.

## 5. Observation checklist

Tick/quote per participant on the notes sheet. Evidence = what they *said or did*,
not your interpretation.

- **Hesitations:** where, how long, how resolved (self, hint, guess, stuck).
- **Staging vs committing:** can they say/signal the difference? Watch for
  "move the file", "save = commit", or committing expectations before staging.
- **Prediction:** before key actions, did they expect the right effect?
  (edit → not-yet-committed; stage → change selected for next commit;
  commit → snapshot in history; status → clean report.)
- **Commit graph:** do they find their new commit? Read `main · HEAD` correctly?
- **Terminal transition:** surprise/comfort at `git status`; chip vs typing;
  reaction to the honest-error path if they mistype.
- **Reading load:** re-reads, skipped text, asks you to read, buried in S3 —
  any point where they needed long text to proceed is a finding.
- **Enjoyment:** spontaneous positive/negative signals; post-task ratings on the notes sheet.
- **Assistance used:** Hint button presses, guided chips clicked, facilitator
  interventions (target: zero). Assistance is data, not cheating — record it.
- **Credibility (esp. Profile C):** statements like "that's not how Git works."

## 6. How to run + how to reset a participant

Install once (Node 26 per `.nvmrc`):

```sh
npm install
```

Option A — dev server (auto-reloads code; fine for playtest):

```sh
npm run dev        # open the printed URL, http://localhost:5173/
```

Option B — production build (closer to shipped behaviour; recommended):

```sh
npm run build && npm run preview   # http://localhost:4173/
```

Use a fresh browser profile or an incognito/private window per participant, and
reset between participants on the same browser — **mandatory**: a completed
mission or existing profile contaminates the next session.

**Reset (DevTools only — there is intentionally no in-app reset; that is S13):**

1. Open the game, press `F12` (or Cmd+Option+I).
2. Go to the **Application** tab → **Local Storage** → select the game origin
   (`http://localhost:5173` or `http://localhost:4173`).
3. Delete these two keys:
   - `gitquest:v1` — profile, repository state, mission evidence (the save)
   - `ui-preferences` — light/dark choice (delete so the next participant
     starts on the default dark theme like a first run)
4. Reload the page (`F5`). Verify: the Profile Setup screen appears, dark theme.
   - Shortcut via Console tab instead:
     `localStorage.removeItem("gitquest:v1"); localStorage.removeItem("ui-preferences"); location.reload();`

Note: deleting only `gitquest:v1` keeps the previous participant's theme — fine
for a reload-resume check, wrong for a fresh participant.

Keep participant notes anonymous (codes like `A1`, `B2`), store them outside the
repo, and never commit identifying information (docs/10 data-minimisation).
Screen recording only with explicit consent.
