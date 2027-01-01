import { loadSettings } from "./core.js";
import { translator } from "./i18n.js";
import { buildNav } from "./nav.js";

const t = translator((await loadSettings()).uiLanguage);
document.documentElement.lang = t.lang;
document.getElementById("title").textContent = t("license");
document.getElementById("text").textContent = await (await fetch("LICENSE.txt")).text();
buildNav(t, "about");
