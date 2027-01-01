// Chat: im Menü der Symbolleiste und im eigenen Tab, überall derselbe Stand. Die Antwort entsteht im
// Hintergrund (background.js) und geht weiter, wenn das Menü zugeht.
import { api, loadSettings, hasConsent } from "./core.js";
import { buildPages } from "./nav.js";
import { translator } from "./i18n.js";

const $ = id => document.getElementById(id);
const popup = document.body.classList.contains("popup");
const s = await loadSettings();
const t = translator(s.uiLanguage);
// Der Verlauf liegt nur im Arbeitsspeicher des Browsers und ist nach dem Beenden weg.
const memory = api.storage.session;
let { chat: messages = [], chatLive: live = null, draft = null, chatModel = null } = await memory.get(["chat", "chatLive", "draft", "chatModel"]);
const TOUCH = matchMedia("(pointer: coarse)").matches;
const me = crypto.randomUUID();
const running = () => Boolean(live && !live.error);

const h = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

document.documentElement.lang = t.lang;
for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
for (const el of document.querySelectorAll("[data-title]")) { el.title = t(el.dataset.title); el.setAttribute("aria-label", el.title); }
$("input").placeholder = t("chatPlaceholder");
$("input").setAttribute("aria-label", t("chatPlaceholder"));
$("model").setAttribute("aria-label", t("model"));
$("input").value = draft?.text ?? "";

let defaultModel = null;
async function loadModels() {
  const list = await api.runtime.sendMessage({ type: "models" });
  const options = rows => rows.map(o => h("option", { value: o.ref, textContent: o.label }));
  $("model").replaceChildren(...options(list.options), ...list.groups.map(g => h("optgroup", { label: g.label }, ...options(g.options))));
  // Die Wahl gilt, bis in den Einstellungen ein anderes Standardmodell gewählt wird.
  if (chatModel?.standard !== list.current || ![...$("model").options].some(o => o.value === chatModel.ref)) chatModel = null;
  $("model").value = chatModel?.ref ?? list.current;
  defaultModel = list.current;
}
await loadModels();
$("model").addEventListener("change", () => memory.set({ chatModel: chatModel = { ref: $("model").value, standard: defaultModel } }));
api.storage.onChanged.addListener((changes, area) => {
  if (area === "session") {
    if (changes.chat) messages = changes.chat.newValue ?? [];
    if (changes.chatLive) live = changes.chatLive.newValue ?? null;
    // Eigenes Tippen nicht überschreiben: nur übernehmen, was von woanders kommt.
    if (changes.draft?.newValue && changes.draft.newValue.by !== me) $("input").value = changes.draft.newValue.text;
    if (changes.chat || (changes.chatLive && !liveBubble())) render();
  }
  if (area === "local" && !(Object.keys(changes).length === 1 && changes.lastRoutes)) loadModels();
});

const saveDraft = text => memory.set({ draft: { text, by: me } });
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

const liveText = () => live.text ?? t(live.status, { model: live.model });
// Beim Schreiben nur die letzte Blase ändern, nicht den ganzen Verlauf neu aufbauen.
function liveBubble() {
  const el = $("log").querySelector(".live");
  if (!el || !running()) return false;
  const low = $("log").scrollHeight - $("log").scrollTop - $("log").clientHeight < 60;
  el.textContent = liveText();
  if (low) toEnd();
  return true;
}

function render() {
  $("log").replaceChildren(...(messages.length ? messages.flatMap(bubble) : live ? [] : [h("p", { className: "empty", textContent: t(!hasConsent(s) ? "eConsent" : popup ? "chatEmpty" : "chatEmptyTab") })]));
  if (running()) $("log").append(h("div", { className: "msg assistant live", textContent: liveText() }));
  $("send").textContent = t(running() ? "chatStop" : "chatSend");
  if (live?.error) showError(live.error, live.action);
  toEnd();
}

function showError(message, action) {
  const box = h("div", { className: "msg error", textContent: message });
  if (action === "options") {
    const b = h("button", { type: "button", textContent: t("settings") });
    b.addEventListener("click", async () => { await api.runtime.sendMessage({ type: "options" }); if (popup) window.close(); });
    box.append(h("br"), b);
  }
  $("log").append(box);
  toEnd();
}

async function send() {
  const content = $("input").value.trim();
  if (!content || running()) return;
  $("input").value = "";
  messages = [...messages, { role: "user", content }].slice(-40);
  live = { status: "connecting" };
  render();
  await memory.set({ chat: messages, chatLive: live, draft: { text: "", by: me } });
  api.runtime.sendMessage({ type: "chatSend", model: $("model").value });
}
const stop = () => api.runtime.sendMessage({ type: "chatStop" });

$("form").addEventListener("submit", e => {
  e.preventDefault();
  running() ? stop() : send();
});
$("input").addEventListener("input", () => saveDraft($("input").value));
$("input").addEventListener("keydown", e => {
  if (e.key === "Enter" && !TOUCH && !e.shiftKey && !e.isComposing ) { e.preventDefault(); send(); }
});
$("new").addEventListener("click", async () => {
  await memory.set({ chat: [], ...(!running() && { chatLive: null }) });
  stop();
  $("input").focus();
});

if (popup) {
  $("tab").addEventListener("click", async () => { await api.runtime.sendMessage({ type: "chatTab" }); window.close(); });
  $("quote").addEventListener("click", async () => {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    const text = await api.tabs.sendMessage(tab.id, { type: "pageText" }, { frameId: 0 }).catch(() => "");
    if (!text) { showError(t("chatNoText")); return; }
    $("input").value = `„${text.slice(0, 8000)}“\n\n${$("input").value}`;
    saveDraft($("input").value);
    $("input").focus();
  });
} else {
  buildPages(t, "chat");
}
// Hat der Browser den Hintergrund mitten in einer Antwort beendet, die Frage zurückholen.
if (running() && !await api.runtime.sendMessage({ type: "chatRunning" })) {
  const question = messages.at(-1)?.role === "user" ? messages.at(-1).content : "";
  await memory.set({ chat: question ? messages.slice(0, -1) : messages, chatLive: { error: t("lost") }, ...(question && { draft: { text: question, by: "" } }) });
}
render();
if (!popup && !TOUCH) $("input").focus();
