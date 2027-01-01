import { api, loadSettings, saveSettings, refreshModels, allProviders, modelsOf, autoCandidates, resolveModel, refOf, mayTrain, labelOf, generate, isReady, hasConsent, signatureOf } from "./core.js";
import { translator } from "./i18n.js";
import { DEFAULT_SOURCES, loadSources } from "./sources.js";

const menus = api.contextMenus ?? api.menus;
const DAY = 24 * 60 * 60 * 1000;

// API-Schlüssel nur für die Erweiterung selbst lesbar machen, nicht für Skripte in Webseiten.
api.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })?.catch?.(() => {});

/* ---------- Kontextmenü ---------- */

let menuQueue = Promise.resolve();
function buildMenu() {
  if (!menus) return menuQueue; // z. B. Firefox für Android: dort über das Chat-Fenster und den Roboter-Knopf
  menuQueue = menuQueue.then(async () => {
    const s = await loadSettings();
    const t = translator(s.uiLanguage);
    await menus.removeAll();
    api.action.setTitle({ title: `{{name}}` });
    // Bewusst nur ein Eintrag je Situation: So steht er direkt im Rechtsklick-Menü
    // und nicht in einem Untermenü.
    menus.create({
      id: "reply",
      title: t("menuReply", { model: labelOf(s.defaultModel, s).replace(/&/g, "&&") }),
      contexts: ["selection", "editable"]
    }, () => void api.runtime.lastError);
    menus.create({
      id: "pick",
      title: t("menuPick"),
      contexts: ["page", "image"]
    }, () => void api.runtime.lastError);
  }).catch(console.error);
  return menuQueue;
}

api.runtime.onInstalled.addListener(({ reason }) => {
  buildMenu();
  syncQuick();
  dropRetiredSources();
  if (reason === "install") showPage("options.html");
});
api.runtime.onStartup.addListener(buildMenu);

// Gemini gehört nicht mehr zu den Voreinstellungen: Schlüssel und Verweise mit entfernen.
async function dropGemini() {
  const s = await loadSettings();
  const gone = ref => /^(gemini|chrome)::/.test(ref);
  const drop = o => Object.fromEntries(Object.entries(o).filter(([k]) => k !== "gemini" && k !== "chrome"));
  await saveSettings({
    keys: drop(s.keys), models: drop(s.models), modelsUpdated: drop(s.modelsUpdated),
    ownModels: s.ownModels.filter(m => m.provider !== "gemini"), favorites: s.favorites.filter(f => !gone(f)),
    defaultModel: gone(s.defaultModel) ? "auto" : s.defaultModel
  });
  await api.storage.local.remove("localReady");
}

// Gespeicherte Listen einmalig an die neuen Voreinstellungen anpassen.
async function dropRetiredSources() {
  const { sources, sourceData, sourcesVersion } = await loadSettings();
  if (sourcesVersion >= 3) return;
  await dropGemini();
  if (sourcesVersion === 2) return saveSettings({ sourcesVersion: 3 });
  const old = "https://github.com/obierlaire/zdr"; // enthielt nie Modelle
  const { [old]: _, ...rest } = sourceData;
  const added = DEFAULT_SOURCES.filter(url => !sources.some(x => x.url === url)).slice(0, 1).map(url => ({ url, on: true }));
  await saveSettings({ sourcesVersion: 3, sources: [...added, ...sources.filter(x => x.url !== old)], sourceData: rest });
}
api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (["defaultModel", "models", "keys", "customProviders", "ovh", "kilo", "strict", "sources", "sourceData", "uiLanguage"].some(k => changes[k])) buildMenu();
  if (changes.quick) syncQuick();
});

/* ---------- 1-Klick-Knopf (nur mit ausdrücklich erteiltem Zugriff auf alle Websites) ---------- */

const ALL_SITES = { origins: ["https://*/*", "http://*/*"] };
let quickQueue = Promise.resolve();
function syncQuick() {
  quickQueue = quickQueue.then(async () => {
    const on = (await loadSettings()).quick && await api.permissions.contains(ALL_SITES);
    const existing = await api.scripting.getRegisteredContentScripts({ ids: ["quick"] });
    if (on && !existing.length) {
      await api.scripting.registerContentScripts([{ id: "quick", matches: ALL_SITES.origins, js: ["quick.js"], runAt: "document_idle" }]);
    } else if (!on && existing.length) {
      await api.scripting.unregisterContentScripts({ ids: ["quick"] });
    }
  }).catch(console.error);
}
api.permissions.onRemoved.addListener(syncQuick);
api.permissions.onAdded.addListener(syncQuick);

/* ---------- Auslöser ---------- */

async function attach(tabId) {
  // Browser-interne Seiten, Add-on-Stores usw. sind für Erweiterungen gesperrt.
  return api.scripting.executeScript({ target: { tabId }, files: ["content.js"], injectImmediately: true }).then(() => true, () => false);
}
const tell = (tabId, message) => api.tabs.sendMessage(tabId, message, { frameId: 0 }).catch(() => null);
async function send(tab, message) {
  if (!await attach(tab.id)) return false;
  await tell(tab.id, message);
  return true;
}

/* Das Menü gehört zur Symbolleiste. Nach einem Rechtsklick geht es mit der Inhaltsauswahl auf. Firefox erlaubt
   das nur unmittelbar beim Klick, also vor jedem await. Geht es nicht, genügt die Zeile in der Seite. */
let wanted = 0;
function openMenu() {
  wanted = Date.now();
  try { api.action.openPopup?.()?.catch?.(() => {}); } catch { /* ältere Browser, Smartphones */ }
}

menus?.onClicked.addListener(async (info, tab) => {
  openMenu();
  const message = info.menuItemId === "pick" ? { type: "pick" }
    : { type: "reply", editable: Boolean(info.editable), selectionText: info.selectionText ?? "" };
  // Im Textfeld oder zum Weiterwählen: eine in einem anderen Tab begonnene Auswahl mitnehmen.
  if (message.type === "pick" || (message.editable && !message.selectionText)) await takeOver(tab.id);
  send(tab, message);
});

/* Es gibt immer nur eine Auswahl. Hier steht, in welchem Tab sie gerade liegt. */
const ownerOf = async () => (await api.storage.session.get("owner")).owner ?? null;
async function setActive(tabId, { on, n }) {
  const owner = await ownerOf();
  if (!on && owner !== tabId) return;
  if (on && owner !== null && owner !== tabId) tell(owner, { type: "release" });
  await api.storage.session.set({ owner: on ? tabId : null });
  api.action.setBadgeBackgroundColor?.({ color: "#b70017" });
  api.action.setBadgeText?.({ text: on && n ? String(n) : "" });
}
let activeQueue = Promise.resolve();

/* Holt die Auswahl in diesen Tab. Liefert den Tab, in dem sie danach liegt. */
async function takeOver(tabId) {
  const owner = await ownerOf();
  if (owner === null || owner === tabId) return owner;
  const data = await tell(owner, { type: "export" });
  if (!data) return null;
  if (data.busy || !await attach(tabId)) return owner;
  await tell(tabId, { type: "import", data });
  return tabId;
}

/* Für Chat und Einstellungen gibt es nur einen gemeinsamen Tab. Ist er schon offen, wird er nach vorn geholt. */
let opening = Promise.resolve();
const showPage = page => opening = opening.then(() => openPage(page)).catch(console.error);
const askPage = () => api.runtime.sendMessage({ type: "whichTab" }).catch(() => null); // antwortet nav.js
async function openPage(page) {
  const root = api.runtime.getURL("");
  const open = await askPage() ?? (await api.tabs.query({})).find(t => t.url?.startsWith(root)); // zweites: schlafender Tab
  const tab = open && await api.tabs.update(open.id, { active: true, ...(new URL(open.url).pathname === `/${page}` ? {} : { url: page }) }).catch(() => null);
  if (tab) { await api.windows?.update(tab.windowId, { focused: true }); return; }
  await api.tabs.create({ url: page });
  for (let i = 0; i < 20 && !await askPage(); i++) await new Promise(done => setTimeout(done, 100)); // gegen schnelle Mehrfachklicks
}

async function pick(tab) {
  if (!tab) [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const { quick } = await loadSettings();
  if (tab && !await send(tab, { type: "toggle", quick })) openMenu();
}
api.commands?.onCommand.addListener((command, tab) => { if (command === "pick") pick(tab); });

/* ---------- Anfragen aus dem Panel ---------- */

api.runtime.onMessage.addListener((msg, sender, respond) => {
  if (sender.id !== api.runtime.id) return;
  if (msg.type === "options") showPage("options.html");
  if (msg.type === "chatTab") showPage("chat.html");
  // Das Menü fragt beim Öffnen, was zu zeigen ist.
  if (msg.type === "menu") {
    const pick = Date.now() - wanted < 4000;
    wanted = 0;
    attach(msg.tabId).then(ok => respond({ ok, pick }));
    return true;
  }
  if (msg.type === "takeOver") { takeOver(msg.tabId).then(respond); return true; }
  if (msg.type === "active" && sender.tab) activeQueue = activeQueue.then(() => setActive(sender.tab.id, msg)).catch(console.error);
  if (msg.type === "chatSend") chatSend(msg.model);
  if (msg.type === "chatStop") chatAbort?.abort();
  if (msg.type === "chatRunning") respond(Boolean(chatAbort));
  if (msg.type === "quick" && sender.tab) send(sender.tab, { type: "reply", editable: false, selectionText: msg.selectionText });
  if (msg.type === "quickLabel") {
    loadSettings().then(s => respond(translator(s.uiLanguage)("quickButton")));
    return true;
  }
  if (msg.type === "models") {
    modelMenu().then(respond);
    return true;
  }
});

/* Auswahl für Antwort-Fenster und Chat: Automatik, dann Standardmodell und ★, dann alle übrigen
   kostenlosen Modelle der eingerichteten Anbieter. Kostenpflichtige erscheinen nur mit ★ oder als Standard. */
async function modelMenu() {
  const s = await loadSettings();
  const t = translator(s.uiLanguage);
  const auto = autoCandidates(s)[0];
  const seen = new Set();
  const option = (p, m) => {
    const ref = refOf(p.id, m.id);
    seen.add(ref);
    return { ref, label: mayTrain(p, m) ? `${m.name} (${t("trains")})` : m.name };
  };
  const ready = allProviders(s).filter(p => isReady(p, s)).map(p => ({ p, models: modelsOf(p.id, s) }));
  const top = [];
  for (const ref of new Set([s.defaultModel, ...s.favorites])) {
    const hit = ref !== "auto" && resolveModel(ref, s);
    if (!hit) continue;
    // Ein nicht mehr angebotenes Modell bleibt nur als Standard sichtbar, damit klar ist, was eingestellt ist.
    if (ref === s.defaultModel || ready.some(r => r.p.id === hit.provider.id && r.models.some(m => m.id === hit.model.id))) top.push(option(hit.provider, hit.model));
  }
  const groups = ready.map(({ p, models }) => ({
    label: p.name,
    options: models.filter(m => (m.free || m.own || p.custom) && !seen.has(refOf(p.id, m.id)))
      .sort((a, b) => a.name.localeCompare(b.name)).map(m => option(p, m))
  }));
  return {
    strings: t.all(),
    current: s.defaultModel,
    options: [{ ref: "auto", label: auto ? `${t("auto")} (${auto.model.name})` : t("auto") }],
    groups: [{ label: t("favGroup"), options: top }, ...groups].filter(g => g.options.length)
  };
}

api.runtime.onConnect.addListener(port => {
  if (port.name !== "generate" || port.sender?.id !== api.runtime.id) return;
  const abort = new AbortController();
  port.onDisconnect.addListener(() => abort.abort());
  const post = m => { try { port.postMessage(m); } catch { abort.abort(); } };

  port.onMessage.addListener(async msg => {
    if (msg.type !== "generate") return; // "ping" hält nur den Hintergrundprozess wach
    try {
      const s = await freshSettings();
      const result = await generate(msg.request, s, {
        signal: abort.signal,
        onModel: name => post({ type: "model", name }),
        onThinking: () => post({ type: "thinking" }),
        onText: text => post({ type: "text", text })
      });
      post({ type: "done", ...result, signature: signatureOf(s) });
    } catch (e) {
      if (!abort.signal.aborted) post({ type: "error", message: e.message, action: e.action ?? null });
    }
  });
});

/* Der Chat läuft hier, damit die Antwort weitergeht, wenn das Menü zugeht. Der Stand liegt im Arbeitsspeicher
   des Browsers: chat = Verlauf, chatLive = was gerade entsteht oder schiefging. */
let chatAbort = null;
async function chatSend(model) {
  if (chatAbort) return;
  const abort = chatAbort = new AbortController();
  const memory = api.storage.session;
  const awake = setInterval(() => memory.set({ awake: Date.now() }), 15000); // sonst beendet der Browser den Hintergrund
  const { chat = [] } = await memory.get("chat");
  let name = "", last = 0;
  const live = state => abort.signal.aborted ? null : memory.set({ chatLive: state });
  try {
    await live({ status: "connecting" });
    const s = await freshSettings();
    const r = await generate({ chat: chat.slice(-20).map(({ role, content }) => ({ role, content })), model }, s, {
      signal: abort.signal,
      onModel: m => { name = m; live({ status: "writes", model: m }); },
      onThinking: () => live({ status: "thinks", model: name }),
      onText: text => { if (Date.now() - last > 80) { last = Date.now(); live({ text }); } }
    });
    if (abort.signal.aborted) throw new Error("abgebrochen");
    await memory.set({ chat: [...chat, { role: "assistant", content: r.text, by: `${r.model}, ${r.provider}`, signature: signatureOf(s) }].slice(-40), chatLive: null });
  } catch (e) {
    // Frage zurück ins Eingabefeld, damit nichts verloren geht. „Neuer Chat“ hat den Verlauf schon geleert.
    const now = (await memory.get("chat")).chat ?? [];
    if (now.length) await memory.set({ chat: now.slice(0, -1), draft: { text: now.at(-1).content, by: "" } });
    await memory.set({ chatLive: abort.signal.aborted ? null : { error: e.message, action: e.action ?? null } });
  } finally {
    clearInterval(awake);
    chatAbort = null;
  }
}

/* Modell-Listen aller eingerichteten Anbieter höchstens einmal täglich auffrischen. Warten muss
   man nur, wenn noch gar keine Modelle da sind. Nach einem Fehlschlag zehn Minuten Pause. */
const tried = new Map();
async function freshSettings() {
  const s = await loadSettings();
  if (!hasConsent(s)) return s;
  const again = key => Date.now() - (tried.get(key) ?? 0) > 10 * 60 * 1000 && Boolean(tried.set(key, Date.now()));
  const jobs = [];
  for (const p of allProviders(s)) {
    if (!isReady(p, s) || Date.now() - (s.modelsUpdated[p.id] ?? 0) < DAY || !again(p.id)) continue;
    const job = refreshModels(p, s).catch(() => {});
    if (!modelsOf(p.id, s).length) jobs.push(job);
  }
  const oldest = Math.min(...s.sources.filter(x => x.on).map(x => s.sourceData[x.url]?.at ?? 0));
  if (Date.now() - oldest > DAY && oldest !== Infinity && again("sources")) {
    const job = loadSources(s).then(sourceData => saveSettings({ sourceData })).catch(() => {});
    if (!oldest) jobs.push(job);
  }
  await Promise.all(jobs);
  return loadSettings();
}
