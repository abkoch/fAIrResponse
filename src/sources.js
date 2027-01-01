// Modell-Listen aus dem Netz. Aus ihnen kommen alle Online-Anbieter und ihre Modelle. Unterstützt werden:
//  - { models: [...] }     z. B. ClawLabsAI/free-ai-models
//  - { providers: [...] }  z. B. mnfst/awesome-free-llm-apis, pacocartones/free-llm-api-hub
//  - Markdown-Tabellen     mit /v1-Adressen der Anbieter
//  - { data: [...] }       die /models-Antwort einer OpenAI-kompatiblen Schnittstelle
// Ein neuer Anbieter bekommt erst dann
// Daten, wenn du ihn selbst einrichtest und der Browser den Zugriff erlaubt hat.

import { blockOf, loadMeta, metaOf } from "./meta.js";

const MAX_BYTES = 3_000_000;
const MAX_ROWS = 500;
const REPO_FILES = ["data/models.json", "data/providers.json", "data.json", "models.json", "providers.json", "README.md"];

const text = (v, max = 120) => typeof v === "string" ? v.trim().slice(0, max) : "";

/* Repository- und Datei-Adressen von GitHub in Rohdaten-Adressen übersetzen. */
export function candidateUrls(address) {
  const u = new URL(address);
  if (u.hostname !== "github.com") return [u.href];
  const [owner, repo, kind, ref, ...path] = u.pathname.split("/").filter(Boolean);
  const raw = `https://raw.githubusercontent.com/${owner}/${repo?.replace(/\.git$/, "")}`;
  if ((kind === "blob" || kind === "raw") && path.length) return [`${raw}/${ref}/${path.join("/")}`];
  return REPO_FILES.map(f => `${raw}/HEAD/${f}`);
}

export const sourceHostPattern = address => {
  const { hostname } = new URL(candidateUrls(address)[0]);
  return `https://${hostname}/*`;
};

function cleanBaseUrl(value) {
  const raw = text(value, 300).replace(/\/+$/, "");
  if (!/^https:\/\//.test(raw) || /[{}<>\s]/.test(raw)) return null; // Platzhalter wie {ACCOUNT_ID} gehen nicht
  try { return new URL(raw).username ? null : raw; } catch { return null; }
}

/* Nur https-Links aus fremden Daten übernehmen. */
export function httpsUrl(v) {
  try { const u = new URL(text(v, 400)); return u.protocol === "https:" ? u.href : null; } catch { return null; }
}

const isZero = v => v === 0 || /^(zero|none|0)$/i.test(String(v ?? ""));

function readModel(m) {
  const id = text(m.id ?? m.model);
  if (!id || m.excluded || (m.kind && m.kind !== "chat")) return null;
  const out = { id };
  // Bei welchem Dienst das Modell läuft, z. B. openrouter.ai
  const page = httpsUrl(m.source);
  if (page) out.host = new URL(page).hostname;
  if (text(m.name)) out.name = text(m.name);
  if (Number.isFinite(m.context_window)) out.context = m.context_window;
  if (Number.isFinite(m.score)) out.score = m.score;
  if (m.data_use) out.trains = m.data_use === "may-train" ? true : m.data_use === "no-training" ? false : null;
  if (m.retention != null) out.zeroRetention = isZero(m.retention);
  return out;
}

/* „262K“ oder „1M“ */
function readSize(v) {
  const m = /^~?([\d.]+)\s*([KM])/i.exec(String(v ?? ""));
  return m ? Math.round(Number(m[1]) * (/k/i.test(m[2]) ? 1000 : 1_000_000)) : undefined;
}

/* Aussagen in Beschreibungen und Fußnoten, soweit eine Liste kein eigenes Feld dafür hat. Verneint zählt nur,
   was ausdrücklich dasteht. Steht irgendwo, dass trainiert wird, geht das vor. */
const SAYS = {
  keyless: /\b(no (api )?key|without (an? )?(api )?key)\b/i,
  trains: /\b(may|can|might|will) (be )?(used|log)\b[^.]{0,60}\b(train|improve)/i,
  noTraining: /\b(no|not|never|nor)\b[^.;]{0,50}\btrain/i,
  noRetention: /\bzero[- ](data )?retention\b|\b(not|never)( be)? (stored|retained|logged|kept)\b/i,
  // „außer“, Fristen und aufbewahrte Teile heben die Aussage auf
  keepsSome: /\b\d+[- ]?(hours?|days?|months?|years?)\b|\bexcept|\bexceptions?\b|\bprefix\b|\bindefinitely\b|\bstored by default\b|\blogs? kept\b/i
};
const keepsOf = v => !v ? null : SAYS.keepsSome.test(v) ? true : SAYS.noRetention.test(v) || /\bdeleted immediately\b|\bnot (persisted|recorded|collected)\b/i.test(v) ? false : null;

// In Fließtext zählt nur der Satz, in dem die Aussage steht.
const keepsIn = said => keepsOf(said.split(/(?<=[.;])\s/).find(x => SAYS.noRetention.test(x)));

// Manche Seiten meinen mit „ohne Konto“ nur eine Spielwiese, einen Nebendienst oder einen öffentlichen Gemeinschaftsschlüssel.
const openToAll = a => Boolean(a) && !/\bapi key\b|\bplayground\b|\bendpoint only\b/i.test(`${a.quote ?? ""} ${a.note ?? ""}`);

function readProvider(p, notes = "") {
  if (p.openai_compatible === false || p.is_text_llm === false) return null;
  const policyField = p.data_policy && typeof p.data_policy === "object" ? p.data_policy : null;
  const baseUrl = cleanBaseUrl(p.baseUrl ?? p.openai_base_url ?? p.base_url);
  const policy = text(p.trainingPolicy ?? p.policy, 200);
  if (!baseUrl || /retired|deprecated/i.test(`${p.status ?? ""} ${p.type ?? ""}`)) return null;
  const list = [p.topModels, p.models_free, p.models].find(Array.isArray) ?? [];
  const about = text(p.description, 400);
  const said = `${about} ${notes}`;
  const keyless = openToAll(p.anonymous_access) || SAYS.keyless.test(said);
  const models = list.map(m => ({ id: text(m?.id ?? m), name: text(m?.name), context: readSize(m?.context) }))
    .filter((m, i) => m.id && !/\s|rerank|embed/i.test(m.id) && !/embedding|speech/i.test(text(list[i]?.modality))).slice(0, 60);
  const country = p.headquarters ?? p.country;
  return {
    models,
    name: text(p.name, 60) || new URL(baseUrl).hostname,
    baseUrl,
    keyUrl: cleanBaseUrl(p.claimUrl ?? p.keys_url ?? p.keyUrl ?? p.url),
    about: httpsUrl(policyField?.source ?? p.docs_url ?? p.docsUrl ?? p.url),
    keyless,
    modelIds: models.map(m => m.id).slice(0, 20),
    trains: typeof policyField?.trains_on_prompts === "boolean" ? policyField.trains_on_prompts
      : typeof p.trainingSafe === "boolean" ? !p.trainingSafe
      : SAYS.trains.test(said) ? true : SAYS.noTraining.test(said) ? false : null,
    keeps: policyField ? keepsOf(text(policyField.retention, 200))
      : p.retention != null || /zero (data )?retention/i.test(policy) ? !(isZero(p.retention) || /zero (data )?retention/i.test(policy)) : keepsIn(said),
    headquarters: /^[A-Z]{2}$/.test(country ?? "") ? country : null,
    datacenters: (Array.isArray(p.datacenters) ? p.datacenters : /\bhosted in (the )?EU\b/.test(about) ? ["EU"] : []).filter(c => /^[A-Z]{2}$/.test(c)).slice(0, 30),
    // Einmaliges Startguthaben ist kein kostenloser Zugang. Die Datenregeln des Anbieters zählen trotzdem.
    ...(p.category === "trial" && !keyless && { trial: true }),
    quota: text(p.quotaSummary, 140) || text(p.rate_limits, 260) || about.slice(0, 260)
  };
}

function readMarkdown(md) {
  const providers = [];
  for (const line of md.split("\n")) {
    if (!line.trim().startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map(c => c.trim());
    const plain = c => text(c.replace(/<[^>]*>/g, "").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`]/g, ""), 120);
    const url = cells.map(c => c.match(/https:\/\/[^\s`)<|]+\/v\d[^\s`)<|]*/)?.[0]).find(Boolean);
    const names = cells.map(plain).filter(Boolean);
    if (!names.length || /^:?-+/.test(names[0])) continue;
    const p = url && readProvider({ name: names[0], baseUrl: url });
    if (p) providers.push(p);
  }
  return { models: [], providers };
}

export function parseSource(body, url) {
  let json = null;
  try { json = JSON.parse(body); } catch { /* dann Markdown */ }
  if (json === null) return readMarkdown(body);
  const out = { models: [], providers: [] };
  if (Array.isArray(json.providers)) {
    const notes = new Map((Array.isArray(json.footnotes) ? json.footnotes : []).map(f => [f?.id, text(f?.text, 2000)]));
    out.providers = json.providers.slice(0, MAX_ROWS).map(p => p && readProvider(p, notes.get(p.footnoteRef))).filter(Boolean);
  }
  if (Array.isArray(json.models ?? json)) out.models = (json.models ?? json).slice(0, MAX_ROWS).map(readModel).filter(Boolean);
  if (Array.isArray(json.data)) {
    const p = readProvider({ baseUrl: url.replace(/\/models\/?(\?.*)?$/, ""), models: json.data });
    if (p) out.providers.push(p);
  }
  return out;
}

export async function loadSource(address) {
  let last = "404";
  for (const url of candidateUrls(address)) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000), credentials: "omit", redirect: "follow" });
    if (!res.ok) { last = String(res.status); continue; }
    const body = await res.text();
    if (body.length > MAX_BYTES) throw new Error("> 3 MB");
    const data = parseSource(body, url);
    if (data.models.length || data.providers.length) return data;
    last = "empty";
  }
  throw new Error(last);
}

/* Lädt alle eingeschalteten Listen. Scheitert eine, bleiben ihre bisherigen Daten erhalten. */
export async function loadSources(s) {
  const out = {};
  const usable = s.sources.filter(x => !blockOf(x.url, s));
  await Promise.all(usable.map(async ({ url, on }) => {
    const old = s.sourceData[url];
    if (!on) { if (old) out[url] = old; return; }
    try { out[url] = { at: Date.now(), ...await loadSource(url) }; }
    catch (e) { out[url] = { models: [], providers: [], ...old, at: Date.now(), error: e.message }; }
  }));
  return out;
}

/* lists.json und danach alle Listen laden. Ergebnis: was zu speichern ist. */
export async function refreshLists(s) {
  const meta = await loadMeta(s);
  return { meta, sourceData: await loadSources({ ...s, meta }) };
}

/* Empfohlene Listen, die noch nicht eingetragen sind. Sie kommen nie von selbst dazu. */
export const newLists = s => metaOf(s).lists.filter(url => !s.sources.some(x => x.url === url) && !blockOf(url, s));

const active = s => s.sources.filter(x => x.on && !blockOf(x.url, s)).map(x => s.sourceData[x.url]).filter(Boolean);
const bare = id => id.toLowerCase().replace(/^.*\//, "").replace(/:free$/, "");

/* Höchste Bewertung eines Modells aus den eingeschalteten Listen, sonst 0. */
export function scoreOf(id, s) {
  const key = bare(id);
  return Math.max(0, ...active(s).flatMap(d => d.models).filter(m => m.score && bare(m.id) === key).map(m => m.score));
}

const hostOf = url => new URL(url).hostname;

/* Aktuelle Angaben der Listen zu einem Anbieter. Widersprechen sie sich, zählt die strengere. */
export function listedProvider(provider, s) {
  const host = hostOf(provider.baseUrl);
  const hits = active(s).flatMap(d => d.providers).filter(p => hostOf(p.baseUrl) === host);
  const worst = key => hits.some(p => p[key] === true) ? true : hits.some(p => p[key] === false) ? false : null;
  const first = (key, empty) => hits.map(p => p[key]).find(v => v?.length) ?? empty;
  return hits.length ? {
    trains: worst("trains"), keeps: worst("keeps"),
    headquarters: first("headquarters", null), datacenters: first("datacenters", []), quota: first("quota", ""),
    keyless: hits.some(p => p.keyless), about: first("about", null)
  } : null;
}

/* Alle Modelle, die eingeschaltete Listen bei diesem Anbieter führen: Kennung in Kleinbuchstaben -> Angaben. */
export function listedModels(provider, s) {
  const host = hostOf(provider.baseUrl);
  const out = new Map();
  const add = m => {
    const key = m.id.toLowerCase();
    const old = out.get(key);
    out.set(key, {
      id: old?.id ?? m.id, name: old?.name || m.name, context: old?.context ?? m.context,
      trains: old?.trains === true || m.trains === true ? true : old?.trains ?? m.trains ?? null
    });
  };
  for (const d of active(s)) {
    for (const p of d.providers) if (hostOf(p.baseUrl) === host && !p.trial) (p.models ?? []).forEach(add);
    for (const m of d.models) if (m.host === host) add(m);
  }
  return out;
}

/* Alle Anbieter aus den Listen, je Server einer. Zuerst die ohne Schlüssel, dann die datensparsamen. */
export function foundProviders(s) {
  const byHost = new Map();
  for (const p of active(s).flatMap(d => d.providers)) {
    const host = hostOf(p.baseUrl);
    if (p.trial || blockOf(p.baseUrl, s)) continue;
    const old = byHost.get(host);
    if (!old) byHost.set(host, p);
    else if (!old.keyUrl) byHost.set(host, { ...old, keyUrl: p.keyUrl });
  }
  const rank = p => (p.keyless ? 4 : 0) + (p.trains === false ? 2 : p.trains === true ? -3 : 0) + (p.keeps === false ? 1 : 0);
  return [...byHost.values()].map(p => ({ ...p, ...listedProvider(p, s) })).sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
}

/* Kurzname aus der Adresse, z. B. groq für api.groq.com. Er bleibt gleich, solange die Adresse gleich bleibt. */
export function shortId(baseUrl) {
  const p = hostOf(baseUrl).split(".");
  const at = p.length > 2 && p.at(-1).length === 2 && /^(co|com|net|org|ac|gov|edu)$/.test(p.at(-2)) ? -3 : -2;
  return p.at(at) ?? p[0];
}
