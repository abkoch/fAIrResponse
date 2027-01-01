// Dasselbe Menü wie in den Einstellungen für alle anderen Seiten der Erweiterung.
const PAGES = [["providers", "hAccess"], ["models", "hModels"], ["sources", "tabSources"], ["quick", "tabQuick"],
  ["signature", "tabSign"], ["style", "hStyle"], ["privacy", "hPrivacy"], ["about", "tabAbout"]];

export function buildNav(t, current = "") {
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
