import { api } from "./api.js";
// Dasselbe Menü wie in den Einstellungen für alle anderen Seiten der Erweiterung.
const PAGES = [["providers", "hAccess"], ["models", "hModels"], ["sources", "tabSources"], ["quick", "tabQuick"],
  ["signature", "tabSign"], ["style", "hStyle"], ["privacy", "hPrivacy"], ["about", "tabAbout"]];

/* Oberste Ebene im eigenen Tab: Chat und Einstellungen. */
let listening = false;
export function buildPages(t, current) {
  const nav = document.getElementById("pages");
  nav.setAttribute("aria-label", "{{name}}");
  nav.replaceChildren(...[["chat", "tabChat"], ["options", "settings"]].map(([id, key]) => {
    const a = document.createElement("a");
    a.href = `${id}.html`;
    a.textContent = t(key);
    if (id === current) a.setAttribute("aria-current", "page");
    return a;
  }));
  if (listening) return;
  listening = true;
  // Nur ein Tab: Öffnet der Browser selbst einen zweiten, etwa über die Add-on-Verwaltung, schließt sich der alte.
  const own = api.tabs.getCurrent();
  own.then(tab => tab && api.runtime.sendMessage({ type: "pageOpened", id: tab.id }).catch(() => {}));
  // Der Hintergrund fragt, ob es den Tab schon gibt (siehe openPage).
  api.runtime.onMessage.addListener((msg, sender, respond) => {
    if (msg.type === "pageOpened") own.then(tab => { if (tab && tab.id !== msg.id) api.tabs.remove(tab.id); });
    if (msg.type !== "whichTab") return;
    api.tabs.getCurrent().then(tab => respond(tab ? { id: tab.id, url: location.href } : null));
    return true;
  });
}

export function buildNav(t, current = "") {
  buildPages(t, "options");
  const tagline = document.querySelector(".tagline");
  if (tagline) tagline.textContent = t("tagline");
  const nav = document.getElementById("tabs");
  nav.setAttribute("aria-label", t("tabs"));
  nav.replaceChildren(...PAGES.map(([id, key]) => {
    const a = document.createElement("a");
    a.href = `options.html#${id}`;
    a.textContent = t(key);
    if (id === current) a.setAttribute("aria-current", "true");
    return a;
  }));
  const active = nav.querySelector("[aria-current]");
  if (active) nav.scrollLeft = active.offsetLeft - 40;

  // „Zurück“ führt zur vorigen Seite, in einem neuen Tab in die Einstellungen.
  const back = document.getElementById("back");
  if (!back) return;
  back.textContent = `← ${t("back")}`;
  back.addEventListener("click", e => {
    if (history.length > 1) { e.preventDefault(); history.back(); }
  });
}
