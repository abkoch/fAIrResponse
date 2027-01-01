import { loadSettings } from "./core.js";
import { translator } from "./i18n.js";
import { buildNav } from "./nav.js";

const show = lang => {
  document.documentElement.lang = lang;
  for (const a of document.querySelectorAll("article")) a.hidden = a.lang !== lang;
};
for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => show(b.dataset.lang));
for (const a of document.querySelectorAll("article a[href^=http]")) { a.target = "_blank"; a.rel = "noreferrer"; }

const t = translator((await loadSettings()).uiLanguage);
show(t.lang === "de" ? "de" : "en");
if (t("legalOnly")) {
  document.getElementById("note").textContent = t("legalOnly");
  document.getElementById("note").hidden = false;
}
buildNav(t, "privacy");
