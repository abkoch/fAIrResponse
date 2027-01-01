// Chat über das Symbol in der Leiste. Läuft als kleines Fenster und auf Wunsch als eigener Tab.
import { api, loadSettings, hasConsent } from "./core.js";
import { buildNav } from "./nav.js";
import { translator } from "./i18n.js";

const $ = id => document.getElementById(id);
const asTab = new URLSearchParams(location.search).has("tab");
const s = await loadSettings();
const t = translator(s.uiLanguage);
// Der Verlauf liegt nur im Arbeitsspeicher des Browsers und ist nach dem Beenden weg.
const memory = api.storage.session;
let messages = (await memory?.get("chat"))?.chat ?? [];
const TOUCH = matchMedia("(pointer: coarse)").matches;
let port = null;
let ping = 0;

const h = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

document.documentElement.lang = t.lang;
document.body.classList.toggle("tab", asTab);
for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
for (const el of document.querySelectorAll("[data-title]")) { el.title = t(el.dataset.title); el.setAttribute("aria-label", el.title); }
$("input").placeholder = t("chatPlaceholder");
$("input").setAttribute("aria-label", t("chatPlaceholder"));
$("model").setAttribute("aria-label", t("model"));
$("tab").hidden = asTab;
$("page").hidden = asTab;

const list = await api.runtime.sendMessage({ type: "models" });
$("model").append(...list.options.map(o => h("option", { value: o.ref, textContent: o.label })));
$("model").value = list.current;

const save = () => memory?.set({ chat: messages.slice(-40) });
const toEnd = () => { $("log").scrollTop = $("log").scrollHeight; };

function bubble(m) {
  const out = [h("div", { className: `msg ${m.role}`, textContent: m.content })];
  if (m.role === "assistant") {
    const copy = h("button", { type: "button", textContent: t("copy") });
    copy.addEventListener("click", async () => {
      await navigator.clipboard.writeText(m.content + (m.signature ? `\n\n${m.signature}` : ""));
      copy.textContent = "✓";
    });
    out.push(h("div", { className: "meta" }, copy, h("span", { textContent: m.by ?? "" })));
  }
  return out;
}

function render() {
  $("log").replaceChildren(...(messages.length ? messages.flatMap(bubble) : [h("p", { className: "empty", textContent: t(hasConsent(s) ? "chatEmpty" : "eConsent") })]));
  $("send").textContent = t(port ? "chatStop" : "chatSend");
  toEnd();
}

function stop() {
  clearInterval(ping);
  port?.disconnect();
  port = null;
}

function showError(message, action) {
  const box = h("div", { className: "msg error", textContent: message });
  if (action === "options") {
    const b = h("button", { type: "button", textContent: t("settings") });
    b.addEventListener("click", () => api.runtime.openOptionsPage());
    box.append(h("br"), b);
  }
  $("log").append(box);
  toEnd();
}

function send() {
  const content = $("input").value.trim();
  if (!content) return;
  messages.push({ role: "user", content });
  $("input").value = "";
  const p = port = api.runtime.connect({ name: "generate" });
  ping = setInterval(() => p.postMessage({ type: "ping" }), 15000);
  render();
  const live = h("div", { className: "msg assistant", textContent: t("connecting") });
  $("log").append(live);
  toEnd();

  let model = "";
  p.onMessage.addListener(m => {
    if (p !== port) return;
    if (m.type === "model") { model = m.name; live.textContent = t("writes", { model }); }
    if (m.type === "thinking") live.textContent = t("thinks", { model });
    if (m.type === "text") { live.textContent = m.text; toEnd(); }
    if (m.type === "done") {
      stop();
      messages.push({ role: "assistant", content: m.text, by: `${m.model}, ${m.provider}`, signature: m.signature });
      save();
      render();
    }
    if (m.type === "error") fail(m.message, m.action);
  });
  p.onDisconnect.addListener(() => { if (p === port) fail(t("lost")); });
  p.postMessage({ type: "generate", request: { chat: messages.slice(-20).map(({ role, content }) => ({ role, content })), model: $("model").value } });

  function fail(message, action) {
    stop();
    $("input").value = messages.pop().content; // Frage zurück ins Feld, damit nichts verloren geht
    render();
    showError(message, action);
  }
}

$("form").addEventListener("submit", e => {
  e.preventDefault();
  if (port) { stop(); $("input").value ||= messages.pop().content; render(); } else send();
});
$("input").addEventListener("keydown", e => {
  if (e.key === "Enter" && !TOUCH && !e.shiftKey && !e.isComposing && !port) { e.preventDefault(); send(); }
});
$("new").addEventListener("click", () => { stop(); messages = []; save(); render(); $("input").focus(); });
$("settings").addEventListener("click", () => api.runtime.openOptionsPage());
$("tab").addEventListener("click", async () => {
  await save();
  await api.tabs.create({ url: api.runtime.getURL("chat.html?tab") });
  window.close();
});

const activeTab = async () => (await api.tabs.query({ active: true, currentWindow: true }))[0];
$("pick").addEventListener("click", async () => {
  await api.runtime.sendMessage({ type: "pickTab", tabId: (await activeTab()).id });
  window.close();
});
async function pageSelection() {
  try {
    const [r] = await api.scripting.executeScript({ target: { tabId: (await activeTab()).id }, func: () => getSelection().toString() });
    return r?.result?.trim() ?? "";
  } catch { return ""; /* gesperrte Seite */ }
}
$("answer").addEventListener("click", async () => {
  const selectionText = await pageSelection();
  if (!selectionText) { showError(t("chatNoText")); return; }
  await api.runtime.sendMessage({ type: "replyTab", tabId: (await activeTab()).id, selectionText });
  window.close();
});
$("quote").addEventListener("click", async () => {
  const text = await pageSelection();
  if (!text) { showError(t("chatNoText")); return; }
  $("input").value = `„${text.slice(0, 8000)}“\n\n${$("input").value}`;
  $("input").focus();
});

if (asTab) { $("tabs").hidden = false; buildNav(t); }
render();
if (!TOUCH) $("input").focus(); // sonst verdeckt sofort die Bildschirmtastatur das Fenster
