// Liest data/lists.json mit dem Programmcode jeder veröffentlichten Version ab 1.0.2 ein.
// Kommt eine davon nicht damit zurecht oder fehlt ihr danach etwas, schlägt der Lauf fehl.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const json = JSON.parse(readFileSync("data/lists.json", "utf8"));
const number = v => v.split(".").map(Number);
const since = ([a, b, c]) => a > 1 || (a === 1 && (b > 0 || c >= 2));
const tags = git("tag", "--list", "v*").split("\n").filter(tag => /^v\d+\.\d+\.\d+$/.test(tag) && since(number(tag.slice(1))));
const dir = mkdtempSync(join(tmpdir(), "lists-"));

const sources = [["dieser Stand", readFileSync("src/meta.js", "utf8")], ...tags.map(tag => [tag, git("show", `${tag}:src/meta.js`)])];
for (const [i, [name, code]] of sources.entries()) {
  const file = join(dir, `meta${i}.mjs`);
  writeFileSync(file, code.replace("{{listsUrl}}", "").replace("{{listsJson}}", () => JSON.stringify(json)));
  const { parseMeta } = await import(file);
  const r = parseMeta(json);
  const expect = (ok, what) => { if (!ok) { console.error(`Fehler: ${name} ${what}`); process.exit(1); } };
  expect(r.lists.length === json.lists.length, "liest nicht alle Listen.");
  expect(r.blocked.length === (json.blocked ?? []).length, "liest nicht alle Sperren.");
  for (const [host, rule] of Object.entries(json.providerRules ?? {})) expect(Boolean(r.rules[host]?.default) === Boolean(rule.default), `liest die Regel für ${host} nicht.`);
  console.log(`  ${name}: ${r.lists.length} Listen, ${Object.keys(r.rules).length} Regeln, ${r.blocked.length} Sperren`);
}
