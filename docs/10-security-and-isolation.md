# 10 — Security, Privacy, and Isolation

## 1. Security principle

Never execute untrusted player commands on the main application server or on the host machine with broad privileges.

Real Git practice must run in an isolated, disposable environment.

## 2. Real-Git sandbox requirements

At minimum:
- Per-session or per-mission isolated workspaces.
- Non-root execution.
- Restricted filesystem access.
- No access to application secrets or host credentials.
- Network disabled by default; allow only explicit destinations when required.
- CPU, memory, process, disk, and wall-clock limits.
- Workspace quotas.
- Safe termination and cleanup.
- No privileged container mode.
- No host Docker socket access.
- No mounting sensitive host directories.
- Strict input and output size limits.
- Rate limits and abuse monitoring.

A container alone is not automatically a sufficient security boundary. Evaluate the threat model and isolation technology before exposing real shell access publicly.

## 3. Command policy

For simulated terminal:
- Parse a documented allowlist of Git commands and supported flags.
- Reject unsupported commands clearly.
- Do not pass arbitrary strings to a host shell.
- Validate paths and arguments.
- Avoid shell interpolation.

For real terminal:
- Prefer a constrained execution API or tightly restricted environment.
- Do not expose application credentials.
- Avoid arbitrary network access.
- Consider allowing Git commands first and expanding to a restricted shell only if required by learning outcomes.

## 4. Data protection

- Collect only data needed for accounts, progress, and gameplay.
- Do not collect real GitHub tokens in the initial MVP.
- If external GitHub integration is added later, use secure OAuth/token handling and least privilege.
- Avoid retaining arbitrary player source code longer than necessary.
- Define retention and deletion policies.
- Protect profile and progress data.
- Do not expose one player's repositories or sandbox to another player.

## 5. Abuse and reliability

- Rate-limit environment creation and command execution.
- Prevent resource exhaustion.
- Log infrastructure events without unnecessarily logging sensitive source content.
- Ensure cleanup runs after timeout, disconnect, or mission completion.
- Test concurrent sessions and isolation boundaries.
- Provide a safe fallback if sandbox provisioning fails.

## 6. Security review gate

Do not launch public real-terminal functionality until:
- Threat model is documented.
- Isolation design is reviewed.
- Escape and resource exhaustion tests are performed.
- Secret exposure tests pass.
- Cleanup behaviour is verified.
- Monitoring and incident response are defined.
