// Checks the task library and menus against the spec's rules.
// Usage: deno run --allow-read=supabase tools/check-menus.ts
import { type Area, menus, tasks } from "../supabase/library.ts";
import { librarySql } from "./gen-library.ts";

const SHARES: Record<Area, number> = { play: 35, tactics: 25, endgames: 15, strategy: 15, openings: 10 };
const PREFIX: Record<Area, string> = { play: "play-", tactics: "tac-", endgames: "end-", strategy: "str-", openings: "ope-" };
const errors: string[] = [];
const fail = (msg: string) => errors.push(msg);

const byId = new Map(tasks.map((t) => [t.id, t]));
if (byId.size !== tasks.length) fail("duplicate task ids");

for (const t of tasks) {
  if (!(t.area in SHARES)) fail(`${t.id}: unknown area ${t.area}`);
  if (!t.id.startsWith(PREFIX[t.area])) fail(`${t.id}: id does not start with its area prefix`);
  const maxMin = t.id.startsWith("play-slow-") ? 90 : 60;
  if (t.minutes < 20 || t.minutes > maxMin) fail(`${t.id}: minutes ${t.minutes} outside 20..${maxMin}`);
  for (const [field, text] of [["id", t.id], ["title", t.title], ["detail", t.detail]]) {
    if (/streak|fail/i.test(text)) fail(`${t.id}: ${field} contains banned wording (streak, fail, failed, failure)`);
  }
  if (t.level < 1 || t.level > 10) fail(`${t.id}: level ${t.level} outside 1..10`);
  if (!t.url.startsWith("https://lichess.org/")) fail(`${t.id}: url not on https://lichess.org/`);
  if (/\/study\//.test(t.url)) fail(`${t.id}: study links not allowed`);
  const sentences = t.detail.split(/(?<=[.!?])\s+/).length;
  if (sentences < 2 || sentences > 3) fail(`${t.id}: detail has ${sentences} sentences, want 2 or 3`);
}

const perArea = Object.fromEntries(Object.keys(SHARES).map((a) => [a, tasks.filter((t) => t.area === a).length]));
console.log(`library: ${tasks.length} tasks`, perArea);

for (const [week, m] of Object.entries(menus)) {
  const ids = [...m.core, ...m.extra];
  if (new Set(ids).size !== ids.length) fail(`${week}: a task appears twice`);
  for (const id of ids) if (!byId.has(id)) fail(`${week}: unknown task ${id}`);
  const core = m.core.map((id) => byId.get(id)).filter((t) => t !== undefined);
  const coreMin = core.reduce((s, t) => s + t.minutes, 0);
  const totalMin = ids.reduce((s, id) => s + (byId.get(id)?.minutes ?? 0), 0);
  if (coreMin < 220 || coreMin > 260) fail(`${week}: core minutes ${coreMin} outside 220..260`);
  const shares = (Object.keys(SHARES) as Area[]).map((a) => {
    const min = core.filter((t) => t.area === a).reduce((s, t) => s + t.minutes, 0);
    const pct = (100 * min) / coreMin;
    if (Math.abs(pct - SHARES[a]) > 10) fail(`${week}: ${a} share ${pct.toFixed(1)}% not within 10 points of ${SHARES[a]}%`);
    return `${a} ${min}m ${pct.toFixed(1)}%`;
  });
  const games = core.filter((t) => t.id.startsWith("play-slow-")).length;
  if (games < 2) fail(`${week}: fewer than two slow games in core`);
  console.log(`${week}: core ${coreMin} min, total ${totalMin} min (${(totalMin / 60).toFixed(1)} h), ${core.length} core + ${m.extra.length} extra`);
  console.log(`  ${shares.join(" | ")}`);
}

const sqlPath = new URL("../supabase/03-library.sql", import.meta.url);
if (Deno.readTextFileSync(sqlPath) !== librarySql()) fail("03-library.sql is out of date: run tools/gen-library.ts");

if (errors.length) {
  console.error(`FAIL (${errors.length})\n  ` + errors.join("\n  "));
  Deno.exit(1);
}
console.log("OK: all checks passed");
