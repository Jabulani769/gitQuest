/**
 * Skill evidence framework (docs/03 §3): demonstrated competence is recorded
 * across three dimensions instead of inferring mastery from completion.
 *
 * Evidence is append-only, identified deterministically by
 * `source:skill:dimension`, and carries no clock or randomness so the same
 * playthrough always produces the same log.
 */

export type SkillDimension = "understanding" | "application" | "transfer";

export const SKILL_DIMENSIONS: readonly SkillDimension[] = [
  "understanding",
  "application",
  "transfer",
];

export interface SkillEvidence {
  /** Deterministic identity: `<source>:<skill>:<dimension>`. */
  readonly id: string;
  readonly skill: string;
  readonly dimension: SkillDimension;
  /** Mission or sandbox challenge that produced the evidence. */
  readonly source: string;
  /** One short player-facing sentence. */
  readonly detail: string;
}

export interface EvidenceLog {
  readonly entries: readonly SkillEvidence[];
}

export function createEvidenceLog(): EvidenceLog {
  return { entries: [] };
}

export function evidenceId(source: string, skill: string, dimension: SkillDimension): string {
  return `${source}:${skill}:${dimension}`;
}

export function makeSkillEvidence(input: Omit<SkillEvidence, "id">): SkillEvidence {
  return {
    id: evidenceId(input.source, input.skill, input.dimension),
    ...input,
  };
}

/** Union of evidence, deduplicated by id and sorted by id for determinism. */
export function addEvidence(log: EvidenceLog, entries: readonly SkillEvidence[]): EvidenceLog {
  const byId = new Map<string, SkillEvidence>();
  for (const entry of [...log.entries, ...entries]) {
    byId.set(entry.id, entry);
  }
  const next = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (next.length === log.entries.length && next.every((entry, i) => entry === log.entries[i])) {
    return log;
  }
  return { entries: next };
}

export function hasEvidence(log: EvidenceLog, skill: string, dimension: SkillDimension): boolean {
  return log.entries.some((entry) => entry.skill === skill && entry.dimension === dimension);
}

export interface SkillSummary {
  readonly skill: string;
  readonly understanding: boolean;
  readonly application: boolean;
  readonly transfer: boolean;
}

/** Per-skill dimension flags, sorted by skill name (docs/03 three dimensions). */
export function summarizeSkills(log: EvidenceLog): readonly SkillSummary[] {
  const skills = new Map<string, SkillSummary>();
  for (const entry of log.entries) {
    const current = skills.get(entry.skill) ?? {
      skill: entry.skill,
      understanding: false,
      application: false,
      transfer: false,
    };
    skills.set(entry.skill, { ...current, [entry.dimension]: true });
  }
  return [...skills.values()].sort((a, b) => (a.skill < b.skill ? -1 : a.skill > b.skill ? 1 : 0));
}

/** The minimal shape any mission or challenge evaluation exposes. */
export interface EvaluationLike {
  readonly complete: boolean;
  readonly checks: ReadonlyArray<{ readonly id: string; readonly passed: boolean }>;
}

export interface EvidenceRule {
  readonly checkId: string;
  readonly skill: string;
  readonly dimension: SkillDimension;
  readonly detail: string;
}

/**
 * Turn passed evaluation checks into skill evidence. This is the shared
 * bridge between mission/challenge evaluation and the evidence log, so new
 * missions only declare their rules.
 */
export function collectSkillEvidence(
  source: string,
  evaluation: EvaluationLike,
  rules: readonly EvidenceRule[],
): readonly SkillEvidence[] {
  const passed = new Set(
    evaluation.checks.filter((check) => check.passed).map((check) => check.id),
  );
  return rules
    .filter((rule) => passed.has(rule.checkId))
    .map((rule) =>
      makeSkillEvidence({
        source,
        skill: rule.skill,
        dimension: rule.dimension,
        detail: rule.detail,
      }),
    );
}
