// data/lists.json aus dem Repository: welche Listen empfohlen sind, was für einzelne Server zusätzlich gilt
// und was gesperrt ist. Eine Kopie vom Stand des Bauens liegt im Paket, falls GitHub nicht erreichbar ist.
//
// Zusage an ältere Versionen: Felder kommen nur hinzu. Keines wird umbenannt, entfernt oder umgedeutet.
// Unbekanntes wird hier übersprungen. Ein Bruch bekäme eine zweite Datei, diese bliebe liegen.

export const META_URL = "{{listsUrl}}";
const RAW_BUNDLED = {{listsJson}};

const HOST = /^(?=.{4,120}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
const text = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const https = v => { try { const u = new URL(text(v, 400)); return u.protocol === "https:" && !u.username ? u.href : null; } catch { return null; } };
const bool = v => typeof v === "boolean" ? v : null;

/* Prüft die Datei. Ist sie im Ganzen unbrauchbar, gibt es einen Fehler und der bisherige Stand gilt weiter. */
export function parseMeta(json) {
  if (!json || typeof json !== "object" || !(Number(json.format) >= 1) || !Array.isArray(json.lists)) throw new Error("format");
  const lists = [...new Set(json.lists.map(https).filter(Boolean).map(u => u.replace(/\/$/, "")))].slice(0, 30);
  if (!lists.length) throw new Error("lists");
  const rules = {};
  for (const [host, r] of Object.entries(json.providerRules ?? {}).slice(0, 100)) {
    if (!HOST.test(host) || !r || typeof r !== "object") continue;
    rules[host] = { default: r.default === true, name: text(r.name, 60), trains: bool(r.training), keeps: bool(r.retention), about: https(r.about), terms: https(r.terms) };
  }
  const blocked = (Array.isArray(json.blocked) ? json.blocked : []).slice(0, 500)
    .map(b => typeof b === "string" ? { match: b } : b)
    .map(b => ({ match: text(b?.match, 300).toLowerCase().replace(/\/$/, ""), reason: text(b?.reason, 200) }))
    .filter(b => HOST.test(b.match) || b.match.startsWith("https://"));
  return { updated: /^\d{4}-\d\d-\d\d$/.test(json.updated) ? json.updated : "", lists, rules, blocked };
}

export const BUNDLED = parseMeta(RAW_BUNDLED);

/* Der geltende Stand: die neuere der beiden Fassungen. Aus der Ferne lässt sich der Datenschutz nur verschärfen:
   Ein Anbieter, der ohne weiteres Zutun eingeschaltet wird oder als datensparsam gilt, muss auch im Paket so stehen.
   Sperren gelten aus beiden Fassungen. */
export function metaOf(s) {
  const remote = s.meta?.data;
  if (!remote || remote.updated < BUNDLED.updated) return BUNDLED;
  const rules = {};
  for (const [host, r] of Object.entries(remote.rules)) {
    const own = BUNDLED.rules[host];
    const only = key => r[key] === false && own?.[key] !== false ? null : r[key];
    rules[host] = { ...r, default: r.default && own?.default === true, trains: only("trains"), keeps: only("keeps") };
  }
  const known = new Set(remote.blocked.map(b => b.match));
  return { ...remote, rules, blocked: [...remote.blocked, ...BUNDLED.blocked.filter(b => !known.has(b.match))] };
}

/* Gesperrt? Gilt für die Adresse einer Liste oder den Server eines Anbieters samt seinen Unteradressen. */
export function blockOf(url, s) {
  const address = url.toLowerCase().replace(/\/$/, "");
  const host = new URL(url).hostname;
  return metaOf(s).blocked.find(b => b.match.startsWith("https://") ? address === b.match || address.startsWith(`${b.match}/`) : host === b.match || host.endsWith(`.${b.match}`)) ?? null;
}

export async function loadMeta(s, timeout = 15000) {
  if (!META_URL) return { at: Date.now(), data: null };
  try {
    const res = await fetch(META_URL, { signal: AbortSignal.timeout(timeout), credentials: "omit", cache: "no-cache" });
    if (!res.ok) throw new Error(String(res.status));
    const body = await res.text();
    if (body.length > 300_000) throw new Error("> 300 KB");
    return { at: Date.now(), data: parseMeta(JSON.parse(body)) };
  } catch (e) {
    return { ...s.meta, at: Date.now(), error: e.name === "TimeoutError" ? "Timeout" : e.message };
  }
}
