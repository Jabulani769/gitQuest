#!/usr/bin/env node
/**
 * Local progress monitor for the parallel agent sessions.
 * Reads COORDINATION.md + git status and prints a compact dashboard.
 * No network, no backend. Usage: npm run status
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const FILE = "COORDINATION.md";
const STALE_MINUTES = 30;

if (!existsSync(FILE)) {
  console.error(`No ${FILE} in ${process.cwd()}.`);
  process.exit(1);
}

const text = readFileSync(FILE, "utf8");
const sections = text
  .split(/^## /m)
  .slice(1)
  .map((chunk) => {
    const [title, ...rest] = chunk.split("\n");
    return { title: title.trim(), body: rest.join("\n") };
  });

const get = (prefix) => sections.find((s) => s.title.startsWith(prefix));

const rule = (label) => console.log(`\n${label}\n${"-".repeat(label.length)}`);

/* ---------- git ---------- */
let branch = "?";
let changed = [];
try {
  branch = execSync("git branch --show-current", { encoding: "utf8" }).trim() || "(detached)";
  changed = execSync("git status --short", { encoding: "utf8" }).split("\n").filter(Boolean);
} catch {
  /* not a git repo - fine */
}
rule(`repo  ${branch}`);
if (changed.length === 0) console.log("working tree clean");
else {
  console.log(`${changed.length} changed path(s):`);
  for (const line of changed.slice(0, 12)) console.log(`  ${line}`);
  if (changed.length > 12) console.log(`  ...and ${changed.length - 12} more`);
}

/* ---------- sessions ---------- */
const now = Date.now();
for (const prefix of ["Session A", "Session B"]) {
  const section = get(prefix);
  if (!section) continue;
  const lines = section.body.split("\n");
  const field = (name) =>
    lines
      .find((l) => l.startsWith(`${name}:`))
      ?.slice(name.length + 1)
      .trim() ?? "-";

  const progress = lines.filter((l) => /^- \[[ x]\]/.test(l));
  const done = progress.filter((l) => l.startsWith("- [x]")).length;

  const status = field("Status");
  const updated = field("Last update");
  const parsed = Date.parse(updated);
  const stale =
    !Number.isNaN(parsed) && /working/i.test(status) && now - parsed > STALE_MINUTES * 60_000;

  rule(`${prefix}  [${status}]${stale ? "  ⚠ STALE - check in" : ""}`);
  console.log(`task:     ${field("Current task")}`);
  console.log(`progress: ${done}/${progress.length} challenges done`);
  for (const line of progress.filter((l) => !l.startsWith("- [x]"))) console.log(`  ${line}`);
  console.log(`claims:   ${field("Claims")}`);
  console.log(`updated:  ${updated}`);
  const external = field("External failures / notes");
  if (external !== "-") console.log(`external: ${external}`);
}

/* ---------- claims + gate ---------- */
const claims = get("Active claims");
const gate = get("Gate");
const tableRows = (body) =>
  body
    .split("\n")
    .filter((l) => l.startsWith("|") && !/^\|\s*-/.test(l) && !/^\|\s*_none_/.test(l))
    .slice(1); // drop header

rule("active claims");
const claimRows = claims ? tableRows(claims.body) : [];
console.log(claimRows.length ? claimRows.join("\n") : "none");

rule("gate");
const gateRows = gate ? tableRows(gate.body) : [];
console.log(gateRows.length ? gateRows.join("\n") : "free");

/* ---------- recent log ---------- */
const log = get("Log");
if (log) {
  rule("recent log");
  const rows = log.body
    .split("\n")
    .filter((l) => l.startsWith("|") && !/^\|\s*-/.test(l))
    .slice(1);
  for (const row of rows.slice(-8)) console.log(row);
}
