// Modell-Listen aus dem Netz. Sie bestimmen, welche Modelle der eingebauten Anbieter erscheinen. Unterstützt werden:
//  - { models: [...] }     z. B. ClawLabsAI/free-ai-models
//  - { providers: [...] }  z. B. mnfst/awesome-free-llm-apis, BeyenAI/awesome-free-llm-api-2026
//  - Markdown-Tabellen     mit /v1-Adressen der Anbieter
//  - { data: [...] }       die /models-Antwort einer OpenAI-kompatiblen Schnittstelle
// Ein neuer Anbieter bekommt erst dann
// Daten, wenn du ihn selbst einrichtest und der Browser den Zugriff erlaubt hat.

export const DEFAULT_SOURCES = [
  "https://github.com/mnfst/awesome-free-llm-apis",
  "https://github.com/ClawLabsAI/free-ai-models",
  "https://github.com/BeyenAI/awesome-free-llm-api-2026"
];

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

function readProvider(p) {
  const baseUrl = cleanBaseUrl(p.baseUrl ?? p.base_url);
  const policy = text(p.trainingPolicy ?? p.policy, 200);
  if (!baseUrl || /retired|deprecated/i.test(`${p.status ?? ""} ${p.type ?? ""}`)) return null;
  const list = Array.isArray(p.topModels ?? p.models) ? (p.topModels ?? p.models) : [];
  const about = text(p.description, 400);
  const models = list.map(m => ({ id: text(m?.id ?? m), name: text(m?.name), context: readSize(m?.context) }))
    .filter((m, i) => m.id && !/\s|rerank|embed/i.test(m.id) && !/embedding|speech/i.test(text(list[i]?.modality))).slice(0, 60);
  const country = p.headquarters ?? p.country;
  return {
    models,
    name: text(p.name, 60) || new URL(baseUrl).hostname,
    baseUrl,
    keyUrl: cleanBaseUrl(p.claimUrl ?? p.keyUrl ?? p.url),
    modelIds: models.map(m => m.id).slice(0, 20),
    trains: typeof p.trainingSafe === "boolean" ? !p.trainingSafe : /\b(may|can) be used\b.{0,40}\b(train|improve)/i.test(about) ? true : null,
    keeps: p.retention != null || /zero (data )?retention/i.test(policy) ? !(isZero(p.retention) || /zero (data )?retention/i.test(policy)) : null,
    headquarters: /^[A-Z]{2}$/.test(country ?? "") ? country : null,
    datacenters: (Array.isArray(p.datacenters) ? p.datacenters : /\bhosted in (the )?EU\b/.test(about) ? ["EU"] : []).filter(c => /^[A-Z]{2}$/.test(c)).slice(0, 30),
    quota: text(p.quotaSummary, 140) || about.slice(0, 260),
    noTraining: p.trainingSafe === true,
    noRetention: isZero(p.retention) || /zero (data )?retention/i.test(policy)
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
  if (Array.isArray(json.providers)) out.providers = json.providers.slice(0, MAX_ROWS).map(readProvider).filter(Boolean);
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
  await Promise.all(s.sources.map(async ({ url, on }) => {
    const old = s.sourceData[url];
    if (!on) { if (old) out[url] = old; return; }
    try { out[url] = { at: Date.now(), ...await loadSource(url) }; }
    catch (e) { out[url] = { models: [], providers: [], ...old, at: Date.now(), error: e.message }; }
  }));
  return out;
}

const active = s => s.sources.filter(x => x.on).map(x => s.sourceData[x.url]).filter(Boolean);
const bare = id => id.toLowerCase().replace(/^.*\//, "").replace(/:free$/, "");

/* Höchste Bewertung eines Modells aus den eingeschalteten Listen, sonst 0. */
export function scoreOf(id, s) {
  const key = bare(id);
  return Math.max(0, ...active(s).flatMap(d => d.models).filter(m => m.score && bare(m.id) === key).map(m => m.score));
}

/* Servernamen, unter denen Listen einen Anbieter führen. */
const hostsOf = provider => [new URL(provider.baseUrl).hostname, ...(provider.hosts ?? [])];

/* Aktuelle Angaben der Listen zu einem Anbieter. Widersprechen sie sich, zählt die strengere. */
export function listedProvider(provider, s) {
  const hosts = hostsOf(provider);
  const hits = active(s).flatMap(d => d.providers).filter(p => hosts.includes(new URL(p.baseUrl).hostname));
  const worst = key => hits.some(p => p[key] === true) ? true : hits.some(p => p[key] === false) ? false : null;
  const first = (key, empty) => hits.map(p => p[key]).find(v => v?.length) ?? empty;
  return hits.length ? {
    trains: worst("trains"), keeps: worst("keeps"),
    headquarters: first("headquarters", null), datacenters: first("datacenters", []), quota: first("quota", "")
  } : null;
}

/* Alle Modelle, die eingeschaltete Listen bei diesem Anbieter führen: Kennung in Kleinbuchstaben -> Angaben. */
export function listedModels(provider, s) {
  const hosts = hostsOf(provider);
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
    for (const p of d.providers) if (hosts.includes(new URL(p.baseUrl).hostname)) (p.models ?? []).forEach(add);
    for (const m of d.models) if (hosts.includes(m.host)) add(m);
  }
  return out;
}

export function foundProviders(s) {
  const byHost = new Map();
  for (const p of active(s).flatMap(d => d.providers)) {
    const host = new URL(p.baseUrl).hostname;
    const old = byHost.get(host);
    if (!old) byHost.set(host, p);
    // Widersprechen sich Listen, zählt die strengere Angabe.
    else byHost.set(host, { ...old, modelIds: old.modelIds.length ? old.modelIds : p.modelIds, noTraining: old.noTraining && p.noTraining, noRetention: old.noRetention && p.noRetention });
  }
  return [...byHost.values()].sort((a, b) => (b.noTraining + b.noRetention) - (a.noTraining + a.noRetention));
}
