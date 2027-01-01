import { api, loadSettings, saveSettings, refreshModels, allProviders, modelsOf, autoCandidates, resolveModel, labelOf, generate, isReady, hasConsent, signatureOf } from "./core.js";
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
  if (reason === "install") api.runtime.openOptionsPage();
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

async function send(tab, message) {
  try {
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    await api.tabs.sendMessage(tab.id, message, { frameId: 0 });
    api.action.setBadgeText({ tabId: tab.id, text: "" });
  } catch {
    // Browser-interne Seiten, Add-on-Stores usw. sind für Erweiterungen gesperrt.
    api.action.setBadgeText({ tabId: tab.id, text: "–" });
    const t = translator((await loadSettings()).uiLanguage);
    api.action.setTitle({ tabId: tab.id, title: t("blockedPage") });
  }
}

menus?.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "pick") send(tab, { type: "pick" });
  if (info.menuItemId === "reply") {
    send(tab, { type: "reply", editable: Boolean(info.editable), selectionText: info.selectionText ?? "" });
  }
});
// Das Symbol öffnet den Chat (chat.html). Auswählen geht per Tastenkürzel, Rechtsklick oder aus dem Chat.
async function pick(tab) {
  if (!tab) [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const { quick } = await loadSettings();
  if (tab) await send(tab, { type: "toggle", quick });
}
api.commands?.onCommand.addListener((command, tab) => { if (command === "pick") pick(tab); });

/* ---------- Anfragen aus dem Panel ---------- */

api.runtime.onMessage.addListener((msg, sender, respond) => {
  if (sender.id !== api.runtime.id) return;
  if (msg.type === "options") api.runtime.openOptionsPage();
  if (msg.type === "pickTab") send({ id: msg.tabId }, { type: "pick" });
  if (msg.type === "replyTab") send({ id: msg.tabId }, { type: "reply", editable: false, selectionText: msg.selectionText });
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

async function modelMenu() {
  const s = await loadSettings();
  const refs = [...new Set([s.defaultModel, ...s.favorites])].filter(r => r !== "auto" && resolveModel(r, s));
  const auto = autoCandidates(s)[0];
  const t = translator(s.uiLanguage);
  return {
    strings: t.all(),
    current: s.defaultModel,
    options: [
      { ref: "auto", label: auto ? `${t("auto")} (${auto.model.name})` : t("auto") },
      ...refs.map(ref => ({ ref, label: labelOf(ref, s) }))
    ]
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
