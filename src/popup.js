// Das Menü in der Symbolleiste: Inhaltsauswahl und Chat. Es gibt nur dieses eine, auf jeder Seite dasselbe.
// Die Auswahl selbst liegt in der Webseite (content.js) und bleibt, wenn der Browser das Menü schließt.
import { api, loadSettings } from "./core.js";
import { translator } from "./i18n.js";

const $ = id => document.getElementById(id);
const [tab] = await api.tabs.query({ active: true, currentWindow: true });
const t = translator((await loadSettings()).uiLanguage);
const ICONS = {
  target: "M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  shorter: "M4 7h16M4 12h10M4 17h6",
  undo: "M9 5 4 10l5 5M4 10h10.5a5 5 0 0 1 0 10H11",
  copy: "M9 9h11v11H9zM6 15H4V4h11v2",
  clear: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  bigger: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  settings: "M4 8h7M17 8h3M4 16h3M13 16h7M14 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  close: "M6 6l12 12M18 6 6 18"
};
const h = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
function tool(name, text, onclick, disabled = false) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.append(document.createElementNS(NS, "path"));
  svg.firstChild.setAttribute("d", ICONS[name]);
  const b = h("button", { type: "button", className: "icon", title: text, onclick, disabled }, svg);
  b.setAttribute("aria-label", text);
  return b;
}
const button = (text, onclick, className = "main") => h("button", { type: "button", className, textContent: text, onclick });

/* ---------- Tabs ---------- */

function show(name, remember = true) {
  $("pick").hidden = name !== "pick";
  $("log").hidden = $("form").hidden = name !== "chat";
  for (const [k, b] of Object.entries(tabs)) k === name ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current");
  if (remember) api.storage.session.set({ menuTab: name });
  if (name === "chat" && !matchMedia("(pointer: coarse)").matches) $("input").focus();
  if (name === "chat") $("log").scrollTop = $("log").scrollHeight;
}
const tabs = {
  pick: button(t("tabPick"), () => show("pick"), ""),
  chat: button(t("tabChat"), () => show("chat"), "")
};
const settings = async () => { await api.runtime.sendMessage({ type: "options" }); window.close(); };
$("pages").append(tabs.pick, tabs.chat, h("span"), tool("settings", t("settings"), settings));

/* ---------- Inhaltsauswahl ---------- */

let port = null;
let here = false;    // liegt die Auswahl im gerade sichtbaren Tab?
let view = null;     // Stand aus der Seite
let closing = false;
const tell = message => port?.postMessage(message);

const note = h("input", { placeholder: t("wish") });
note.setAttribute("aria-label", t("wish"));
note.addEventListener("input", () => tell({ note: note.value }));
note.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) $("ask").querySelector(".main")?.click(); });
const model = $("pick-model");
let standard = null;
model.setAttribute("aria-label", t("model"));
model.addEventListener("change", () => tell({ model: model.value }));
api.runtime.sendMessage({ type: "models" }).then(list => {
  const options = rows => rows.map(o => h("option", { value: o.ref, textContent: o.label }));
  model.append(...options(list.options), ...list.groups.map(g => h("optgroup", { label: g.label }, ...options(g.options))));
  standard = list.current;
  setModel(view?.model ?? standard);
});
function setModel(ref) {
  // Seit Beginn der Auswahl wurde in den Einstellungen ein anderes Standardmodell gewählt: Das gilt.
  if (standard && view?.standard && view.standard !== standard) {
    view.standard = view.model = ref = standard;
    tell({ model: standard, standard });
  }
  if (ref && document.activeElement !== model && [...model.options].some(o => o.value === ref)) model.value = ref;
}

// Auf der Seite auswählen: Das Menü macht Platz, sobald die Seite bereit ist.
function start() {
  closing = true;
  tell({ do: "start" });
  setTimeout(() => window.close(), 600);
}
const reply = mode => tell({ do: "reply", mode, note: note.value, ...(model.value && { model: model.value }) });

function render() {
  const v = view;
  const phase = v?.open ? v.phase : "collect";
  const items = v?.open ? v.items : [];
  const n = items.length;
  const idle = phase === "collect" && !n;
  $("heading").textContent = idle ? t("what") : v.heading;
  $("hint").textContent = !port ? t("blockedPage") : idle ? t("pickHere") : v.hint;
  $("hint").className = phase === "error" ? "error" : "soft";

  $("items").hidden = !n || phase === "done" || phase === "await";
  $("items").replaceChildren(...items.map((item, i) => h("li", {},
    h("i", { textContent: i + 1 }),
    h("span", { title: item.text, textContent: item.text.replace(/\s+/g, " ").slice(0, 120) }),
    tool("close", t("deselect", { n: i + 1 }), () => tell({ do: "remove", id: item.id }), phase === "working"))));

  $("answer").hidden = idle || !v.answer || phase === "collect" || phase === "error";
  $("answer").textContent = v?.answer ?? "";
  if (phase === "working") $("answer").scrollTop = $("answer").scrollHeight;

  const copy = async () => { await navigator.clipboard.writeText(v.answer); $("hint").textContent = t("copied"); };
  const main = {
    collect: () => !port ? [] : idle ? [button(t("startPick"), start)] : [note, button(t("answer"), () => reply("new"))],
    working: () => [button(t("cancel"), () => tell({ do: "cancel" }), "")],
    await: () => [button(t("copy"), copy)],
    done: () => [note, button(t("again"), () => reply("again"))],
    error: () => [v.action === "options" ? button(t("settings"), settings, "") : note, button(t("retry"), () => reply("new"))]
  }[phase]?.() ?? [];
  // Das Wunschfeld nur neu einsetzen, wenn es fehlt: Sonst verliert es beim Tippen den Fokus.
  const typing = document.activeElement === note;
  $("ask").replaceChildren(...main);
  if (typing && note.isConnected) note.focus();
  else note.value = v?.note ?? "";
  $("ask").hidden = !main.length;

  const end = tool("clear", t(phase === "await" ? "discard" : "clear"), () => tell({ do: "end" }));
  const more = here ? [tool("target", t(phase === "done" || phase === "await" ? "startPick" : "resume"), start)] : [];
  $("icons").replaceChildren(...({
    collect: () => idle ? [] : [...(v.wider ? [tool("bigger", t("bigger"), () => tell({ do: "bigger" }))] : []), ...more, end],
    await: () => [...more, end],
    done: () => [tool("shorter", t("shorter"), () => reply("shorter")), tool("undo", t("undo"), () => tell({ do: "undo" }), !v.undo), tool("copy", t("copy"), copy), ...more],
    error: () => [...more, end]
  }[phase]?.() ?? []));
  model.hidden = idle || phase === "await";
  $("tools").hidden = idle || phase === "working" || phase === "inserting";
  setModel(v?.model);
}

/* Verbindet das Menü mit der Seite, in der die Auswahl liegt, und wartet auf den ersten Stand. */
function connect(tabId) {
  port?.disconnect();
  view = null;
  here = tabId === tab.id;
  const p = port = api.tabs.connect(tabId, { name: "menu", frameId: 0 });
  return new Promise(done => {
    p.onMessage.addListener(m => {
      if (p !== port) return;
      view = m;
      if (closing && m.picking) { window.close(); return; }
      render();
      done(true);
    });
    p.onDisconnect.addListener(() => { void api.runtime.lastError; if (p === port) { port = view = null; render(); } done(false); });
  });
}

const { ok, pick } = await api.runtime.sendMessage({ type: "menu", tabId: tab.id });
if (ok) await connect(tab.id);
let first = pick || view?.busy || view?.marked;
if (!first) {
  // Läuft in einem anderen Tab eine Auswahl, zieht sie hierher um. Geht das nicht, ist sie trotzdem zu sehen.
  const owner = await api.runtime.sendMessage({ type: "takeOver", tabId: tab.id });
  if (owner !== null && owner !== undefined) { first = true; if (owner !== tab.id) await connect(owner); }
}
else if (!pick && view.marked) tell({ do: "marked" });
render();
show(first ? "pick" : (await api.storage.session.get("menuTab")).menuTab ?? "chat", false);
