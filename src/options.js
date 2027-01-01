import { api, loadSettings, saveSettings, allProviders, refreshModels, modelsOf, autoCandidates, refOf, isReady, hostPattern, generate, hasConsent, isPrivate, suggestions, adopt, mayTrain, policyOf, blockedProviders, defaultRules, keylessUrls, CONSENT_VERSION, SETTINGS_VERSION } from "./core.js";
import { translator, LANGS } from "./i18n.js";
import { refreshLists, newLists, sourceHostPattern } from "./sources.js";
import { metaOf, blockOf } from "./meta.js";
import { buildPages } from "./nav.js";
import { openFlow } from "./flow.js";
import { DONATE_URL, SOURCE_URL } from "./config.js";

const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children);
  return el;
};

let s = await loadSettings();
let t = translator(s.uiLanguage);

function translatePage() {
  t = translator(s.uiLanguage);
  buildPages(t, "options");
  $("notice-close").setAttribute("aria-label", t("close"));
  document.documentElement.lang = t.lang;
  document.title = `{{name}} – ${t("settings")}`;
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll("[data-placeholder]")) {
    el.placeholder = t(el.dataset.placeholder);
    if (!el.closest("label")) el.setAttribute("aria-label", el.placeholder);
  }
  $("uiLanguage").replaceChildren(h("option", { value: "auto" }, t("browserLang")),
    ...Object.entries(LANGS).map(([value, name]) => h("option", { value }, name)));
  $("uiLanguage").value = s.uiLanguage;
  $("tabs").setAttribute("aria-label", t("tabs"));
  $("version").textContent = t("version", { v: api.runtime.getManifest().version });
  $("signatureText").placeholder = t("signDefault");
  $("signatureText").value = s.signatureText || t("signDefault");
}

let noticeTimer = 0;
const hideNotice = () => $("notice").classList.remove("show");
$("notice-close").addEventListener("click", hideNotice);
function status(text, bad = false, stay = false) {
  $("status").textContent = text;
  $("status").classList.toggle("bad", bad);
  $("notice").classList.toggle("show", Boolean(text));
  clearTimeout(noticeTimer);
  if (!bad && !stay) noticeTimer = setTimeout(hideNotice, 6000); // Fehler bleiben bis zum Schließen
}

async function save(patch, message = t("saved")) {
  await saveSettings(patch);
  s = await loadSettings();
  if (message) status(message);
}

// Muss direkt im Klick aufgerufen werden, sonst lehnt der Browser die Nachfrage ab.
const askPermission = provider =>
  api.permissions.request({ origins: [hostPattern(provider.baseUrl)] }).catch(() => false);

const TOUCH = matchMedia("(pointer: coarse)").matches;
document.documentElement.classList.toggle("touch", TOUCH);

/* ---------- Tabs ---------- */

const tabs = [...document.querySelectorAll("[role=tab]")];

function showTab(name, focus = false) {
  const tab = $(`tab-${name}`) ?? tabs[0];
  for (const x of tabs) {
    const on = x === tab;
    x.setAttribute("aria-selected", String(on));
    x.tabIndex = on ? 0 : -1;
    $(x.getAttribute("aria-controls")).hidden = !on;
  }
  // In der Adresse merken, damit Neuladen und direkte Links im selben Abschnitt landen.
  history.replaceState(null, "", `#${tab.id.slice(4)}`);
  if (focus) tab.focus();
  $("tabs").scrollTo?.({ left: tab.offsetLeft - 40 }); // schmale Fenster: Leiste mitführen
}

for (const tab of tabs) tab.addEventListener("click", () => { showTab(tab.id.slice(4)); scrollTo(0, 0); });
$("tabs").addEventListener("keydown", e => {
  const i = tabs.indexOf(document.activeElement);
  const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
  if (next === undefined || i < 0) return;
  e.preventDefault();
  showTab(tabs[(next + tabs.length) % tabs.length].id.slice(4), true);
});
addEventListener("hashchange", () => showTab(location.hash.slice(1)));
showTab(location.hash.slice(1));

/* ---------- Anbieter ---------- */

function renderProviders() {
  $("setup").hidden = allProviders(s).some(p => isReady(p, s));
  $("providers").replaceChildren(...allProviders(s).map(providerCard), ...blockedProviders(s).map(p => h("div", { class: "provider" },
    h("div", { class: "title" }, h("b", {}, p.name), h("span", { class: "tag warn" }, t("blocked"))),
    h("small", {}, `${t("blockedHint")} ${blockOf(p.baseUrl, s).reason}`),
    h("div", { class: "line" }, h("button", { onclick: () => removeProvider(p) }, t("remove"))))));
}

$("more-providers").addEventListener("click", () => { showTab("sources", true); $("found-box").scrollIntoView(); });

const link = (href, label) => h("a", { href, target: "_blank", rel: "noreferrer" }, label);

function keyField(p) {
  const input = h("input", { type: "password", autocomplete: "off", spellcheck: false, value: s.keys[p.id] ?? "", placeholder: t("keyPlaceholder"), "aria-label": t("keyFor", { p: p.name }) });
  return [input, h("button", { class: "main", onclick: async e => {
    const granted = askPermission(p);
    await busy(e.target, async () => {
      if (!await granted) { status(t("noAccess", { p: p.name }), true); return; }
      const keys = { ...s.keys };
      const key = input.value.trim();
      if (key) keys[p.id] = key; else delete keys[p.id];
      await save({ keys });
      if (key || p.custom) await update([p]);
      renderAll();
    });
  } }, t("save"))];
}

function providerCard(p) {
  const ready = isReady(p, s);
  const title = h("div", { class: "title" }, h("b", {}, p.name),
    ...(ready ? [h("span", { class: "tag" }, t("active"))] : []),
    h("span", { class: "links" },
      ...(p.keyUrl ? [link(p.keyUrl, t("getKey"))] : []),
      ...(p.about ? [link(p.about, t("info"))] : []),
      ...(p.terms ? [link(p.terms, t("terms"))] : []),
      ...(p.privacy ? [link(p.privacy, t("privacyPolicy"))] : [])));
  const line = h("div", { class: "line" });
  const testButton = () => h("button", { onclick: e => busy(e.target, () => test(p)) }, t("test"));

  // Hat der Browser den Zugriff auf die Adresse (noch) nicht, lässt er sich hier erteilen.
  if (ready && !p.noKey) api.permissions.contains({ origins: [hostPattern(p.baseUrl)] }).then(ok => {
    if (!ok) line.prepend(h("button", { class: "main", onclick: () => askPermission(p).then(renderAll) }, t("allowAccess")));
  }).catch(() => {});

  if (canDoWithoutKey(p)) {
    line.append(ready
      ? h("button", { onclick: async () => { await save({ on: { ...s.on, [p.id]: false } }); renderAll(); } }, t("disable"))
      : h("button", { class: "main", onclick: e => enable(e.target, p) }, t("enable")));
    if (ready) line.append(testButton());
  } else if (p.noKey) {
    line.append(h("button", { onclick: async e => {
      const granted = askPermission(p);
      await busy(e.target, async () => { await granted; await update([p]); });
    } }, t("connect")));
  } else {
    line.append(...keyField(p));
    if (ready) line.append(testButton());
  }
  // Ohne Schlüssel eingeschaltet, aber aus einer Liste: Ein eigener Schlüssel ist trotzdem möglich.
  const extra = p.custom && canDoWithoutKey(p) ? [h("div", { class: "line" }, ...keyField(p))] : [];
  const { quota, trains, keeps } = policyOf(p, s);
  const facts = [canDoWithoutKey(p) && t("noKeyNeeded"), trains === true && t("trains"), trains === false && t("claimTrain"), keeps === false && t("claimKeep"), !p.noKey && p.claims && trains === null && t("claimNone")].filter(Boolean).join(" · ");
  if (p.custom) line.append(h("button", { onclick: () => removeProvider(p) }, t("remove")));
  return h("div", { class: "provider" }, title, line, ...extra, h("small", {}, p.hintKey ? t(p.hintKey) : p.baseUrl), ...(facts && !p.noKey ? [h("small", {}, facts)] : []),
    ...(quota ? [h("small", {}, t("listQuota", { q: quota }))] : []));
}

// Mit eigenem Schlüssel gilt der Zugang mit Schlüssel. Ohne geht es nur, wenn eine Liste oder die Einschaltung es hergibt.
const canDoWithoutKey = p => !s.keys[p.id] && Boolean(p.listed || s.on[p.id] || (p.claims && keylessUrls(s).has(p.baseUrl)));

async function enable(button, p) {
  const granted = askPermission(p);
  await busy(button, async () => {
    if (!await granted) { status(t("noAccess", { p: p.name }), true); return; }
    await save({ on: { ...s.on, [p.id]: true } });
    await update([p]);
  });
}

async function busy(button, job) {
  button.disabled = true;
  try { await job(); } catch (e) { status(e.message, true); } finally { button.disabled = false; }
}

async function test(p, ref = null) {
  status(t("testing", { p: p.name }));
  const own = s.defaultModel.startsWith(`${p.id}::`) ? s.defaultModel : null;
  const auto = autoCandidates(s).filter(c => c.provider.id === p.id);
  const first = modelsOf(p.id, s)[0];
  const refs = ref ? [ref] : own ? [own] : auto.length ? auto.map(c => c.ref) : first ? [refOf(p.id, first.id)] : [];
  if (!refs.length) { status(t("none"), true); return; }
  let last;
  for (const model of refs) {
    try {
      const result = await generate({ items: ["Hi, does this work?"], model, title: "Test" }, s, {
        signal: new AbortController().signal, onText() {}, onThinking() {}
      });
      status(t("tested", { p: p.name, m: result.model }));
      return;
    } catch (e) { last = e; if (!e.retry) break; }
  }
  throw last;
}

async function removeProvider(p) {
  const drop = o => Object.fromEntries(Object.entries(o).filter(([k]) => k !== p.id));
  const mine = ref => ref.startsWith(`${p.id}::`);
  await save({
    customProviders: s.customProviders.filter(x => x.id !== p.id),
    keys: drop(s.keys), models: drop(s.models), modelsUpdated: drop(s.modelsUpdated),
    ownModels: s.ownModels.filter(m => m.provider !== p.id),
    favorites: s.favorites.filter(f => !mine(f)),
    defaultModel: mine(s.defaultModel) ? "auto" : s.defaultModel
  }, t("removed", { p: p.name }));
  renderAll();
}

$("custom-form").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target;
  const data = Object.fromEntries(new FormData(form));
  const url = new URL(data.baseUrl);
  const modelIds = data.modelIds.split(",").map(x => x.trim()).filter(Boolean);
  const local = /^(localhost|127\.0\.0\.1)$/.test(url.hostname);
  if (url.protocol !== "https:" && !local) { status(t("needHttps"), true); return; }
  const p = {
    id: `custom-${Date.now().toString(36)}`, custom: true, name: data.name.trim(),
    baseUrl: data.baseUrl.trim().replace(/\/(chat\/completions|models)?\/*$/, ""), modelIds
  };
  const granted = askPermission(p);
  await busy(form.querySelector("button"), async () => {
    if (!await granted) { status(t("noAccess", { p: p.name }), true); return; }
    await save({
      customProviders: [...s.customProviders, p],
      keys: data.key.trim() ? { ...s.keys, [p.id]: data.key.trim() } : s.keys
    }, t("saved"));
    form.reset();
    $("custom").open = false;
    await update([p]);
  });
  renderAll();
});

/* ---------- Modelle ---------- */

async function update(providers) {
  status(t("loading"));
  // Ohne geladene Listen gäbe es keine Modelle.
  if (!s.sources.some(x => x.on && s.sourceData[x.url])) await save(await refreshLists(s), null);
  const results = await Promise.allSettled(providers.map(p => refreshModels(p, s)));
  s = await loadSettings();
  const failed = results.flatMap((r, i) => r.status === "rejected" ? [r.reason.message ?? providers[i].name] : []);
  const count = results.reduce((n, r, i) => n + (r.status === "fulfilled" ? modelsOf(providers[i].id, s).filter(m => m.free).length : 0), 0);
  if (failed.length) status(failed.join(" "), true);
  else status(t("loaded", { n: count }));
  renderAll();
}

$("refresh").addEventListener("click", e => busy(e.target, async () => {
  await updateSources();
  await update(allProviders(s).filter(p => isReady(p, s)));
}));

const day = v => new Date(v).toLocaleDateString(t.lang, { day: "numeric", month: "long", timeZone: "UTC" });

function modelRow(p, m) {
  const ref = refOf(p.id, m.id);
  const fav = s.favorites.includes(ref);
  const ready = isReady(p, s);
  const details = [m.id, m.context && t("context", { n: Math.round(m.context / 1000).toLocaleString(t.lang) }), m.expires && t("until", { date: day(m.expires) })].filter(Boolean).join(" · ");
  return h("div", { class: "model" },
    h("label", {},
      h("input", { type: "radio", name: "model", value: ref, checked: s.defaultModel === ref, disabled: !ready && s.defaultModel !== ref }),
      h("span", { class: "info" }, h("b", {}, m.name), h("small", {}, details))),
    h("span", { class: "side" }, h("span", { class: "tags" }, ...[
      policyOf(p, s).trains === false && !p.proxy && "noTrain", (m.zdr || isPrivate(p, m, s)) && "zdrTag", p.proxy && "proxyTag", mayTrain(p, m, s) && "trains"
    ].filter(Boolean).map(k => h("span", { class: "tag warn" }, t(k))), ...(m.free ? [h("span", { class: "tag" }, t("free"))] : []), ...(m.own ? [h("span", { class: "tag warn" }, t("ownTag"))] : [])),
    ...(m.own ? [
      ...(isReady(p, s) ? [h("button", { class: "flow", onclick: e => busy(e.target, () => test(p, ref)) }, t("test"))] : []),
      h("button", { class: "flow", "aria-label": `${t("remove")}: ${m.name}`, onclick: () => removeOwn(p, m) }, t("remove"))] : []),
    h("button", { class: "flow", "aria-label": t("flowOf", { m: m.name }), onclick: () => showFlow([ref]) }, t("flow")),
    h("button", { class: "star", "aria-pressed": String(fav), "aria-label": t("favorite", { m: m.name }), title: "★", disabled: !ready && !fav, onclick: async e => {
      const on = !s.favorites.includes(ref);
      await save({ favorites: on ? [...s.favorites, ref] : s.favorites.filter(f => f !== ref) });
      e.target.setAttribute("aria-pressed", String(on));
      e.target.textContent = on ? "★" : "☆";
    } }, fav ? "★" : "☆")));
}

/* Eigene Modelle: jede Modell-ID bei jedem eingetragenen Anbieter, unabhängig von allen Listen. */
function renderOwnForm() {
  const chosen = $("own-provider").value;
  $("own-provider").replaceChildren(
    ...allProviders(s).map(p => h("option", { value: p.id }, p.name)),
    h("option", { value: "" }, t("ownNew")));
  if ([...$("own-provider").options].some(x => x.value === chosen)) $("own-provider").value = chosen;
}
function toNewProvider(modelId = "") {
  showTab("providers");
  $("custom").open = true;
  if (modelId) $("custom-form").modelIds.value = modelId;
  $("custom").scrollIntoView({ block: "center" });
  $("custom-form").elements.name.focus();
}
$("own-provider").addEventListener("change", () => {
  if (!$("own-provider").value) { toNewProvider($("own-form").elements.id.value.trim()); $("own-provider").selectedIndex = 0; }
});
$("own-form").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target;
  const { provider, id, name, free } = form.elements;
  const model = { provider: provider.value, id: id.value.trim(), name: name.value.trim(), free: free.checked };
  if (!model.id || !model.provider) return;
  const p = allProviders(s).find(x => x.id === model.provider);
  await save({ ownModels: [...s.ownModels.filter(m => m.provider !== p.id || m.id !== model.id), model] }, null);
  form.reset();
  provider.value = p.id;
  $("own").open = false;
  renderAll();
  status(isReady(p, s) ? t("ownSaved", { m: model.name || model.id }) : t("ownNotReady", { p: p.name }), !isReady(p, s));
  document.querySelector(`input[name=model][value="${CSS.escape(refOf(p.id, model.id))}"]`)?.closest(".model").scrollIntoView({ block: "center" });
});
async function removeOwn(p, m) {
  const ref = refOf(p.id, m.id);
  const listed = (s.models[p.id] ?? []).some(x => x.id === m.id);
  await save({
    ownModels: s.ownModels.filter(x => x.provider !== p.id || x.id !== m.id),
    ...(!listed && { favorites: s.favorites.filter(f => f !== ref), defaultModel: s.defaultModel === ref ? "auto" : s.defaultModel })
  }, t("removed", { p: m.name }));
  renderAll();
}

async function showFlow(refs) {
  s = await loadSettings(); // u. a. der zuletzt benutzte Server
  await openFlow(refs, s, t, h);
}
$("auto-flow").addEventListener("click", () => {
  const ready = autoCandidates(s);
  const refs = ready.map(c => c.ref);
  if (refs.length) showFlow(refs); else status(t("none"), true);
});

function renderModels() {
  const query = $("search").value.trim().toLowerCase();
  const onlyFree = $("only-free").checked;
  const blocks = [];
  // Eingerichtete Anbieter zuerst: Nur deren Modelle lassen sich auswählen.
  for (const p of allProviders(s).sort((a, b) => isReady(b, s) - isReady(a, s))) {
    const updated = s.modelsUpdated[p.id];
    if (!isReady(p, s) && !updated && !s.ownModels.some(m => m.provider === p.id)) continue;
    const rows = modelsOf(p.id, s).filter(m => {
      const ref = refOf(p.id, m.id);
      const pinned = m.own || ref === s.defaultModel || s.favorites.includes(ref);
      return (!onlyFree || m.free || pinned || p.custom || (isReady(p, s) && !modelsOf(p.id, s).some(x => x.free))) && (!query || `${m.name} ${m.id}`.toLowerCase().includes(query));
    }).sort((a, b) => a.name.localeCompare(b.name));
    if (!rows.length) continue;
    const when = updated ? t("asOf", { date: new Date(updated).toLocaleString(t.lang, { dateStyle: "medium", timeStyle: "short" }) }) : t("sourceNew");
    blocks.push(h("h3", {}, `${p.name} (${when})`), ...(isReady(p, s) ? [] : [h("p", { class: "soft" }, t("notReady", { p: p.name }))]), ...rows.map(m => modelRow(p, m)));
  }
  $("models").replaceChildren(...(blocks.length ? blocks : [h("p", { class: "soft" }, t("none"))]));

  const ready = autoCandidates(s);
  const order = ready;
  $("auto-order").textContent = order.length ? t("autoOrder", {
    list: order.map(c => c.model.name + (c.model.expires ? ` (${t("until", { date: day(c.model.expires) })})` : "")).join(", ")
  }) : t("autoNone");
  document.querySelector('input[name=model][value=auto]').checked = s.defaultModel === "auto";
}

document.addEventListener("change", e => {
  if (e.target.name === "model") save({ defaultModel: e.target.value }, t("saved"));
});
$("search").addEventListener("input", renderModels);
$("only-free").addEventListener("change", renderModels);

/* ---------- Modell-Listen ---------- */

async function updateSources() {
  status(t("loading"));
  await save(await refreshLists(s), null);
  renderAll();
}
$("lists-refresh").addEventListener("click", e => busy(e.target, async () => {
  await updateSources();
  await update(allProviders(s).filter(p => isReady(p, s)));
  if (s.meta?.error) status(t("metaFail", { e: s.meta.error }), true);
}));
$("autoLists").addEventListener("change", async () => { await save({ autoLists: $("autoLists").checked }); renderAll(); });

const saveSources = async sources => {
  const sourceData = Object.fromEntries(Object.entries(s.sourceData).filter(([url]) => sources.some(x => x.url === url)));
  await save({ sources, sourceData });
  renderAll();
};

const sourceError = e => e === "empty" ? t("sourceEmpty") : t("sourceFail", { e });

function renderSources() {
  $("sources").replaceChildren(...s.sources.map(({ url, on }) => {
    const d = s.sourceData[url];
    const stop = blockOf(url, s);
    const info = stop ? `${t("blockedHint")} ${stop.reason}` : !d ? t("sourceNew") : d.error ? sourceError(d.error)
      : `${t("sourceOk", { m: d.models.length + d.providers.reduce((n, p) => n + (p.models?.length ?? 0), 0), p: d.providers.length })}, ${new Date(d.at).toLocaleString(t.lang, { dateStyle: "medium", timeStyle: "short" })}`;
    return h("div", { class: "source" },
      h("label", {},
        h("input", { type: "checkbox", checked: on && !stop, disabled: Boolean(stop), onchange: e => saveSources(s.sources.map(x => x.url === url ? { url, on: e.target.checked } : x)) }),
        h("span", { class: "info" }, h("b", {}, url.replace(/^https:\/\//, "")), h("small", {}, info))),
      h("button", { onclick: () => saveSources(s.sources.filter(x => x.url !== url)) }, t("remove")));
  }));
  // Alter der Daten. Ohne automatisches Auffrischen nach 30 Tagen deutlicher.
  const at = s.meta?.at ?? 0;
  $("lists-state").textContent = at ? t("listsState", { date: new Date(at).toLocaleString(t.lang, { dateStyle: "medium", timeStyle: "short" }) }) + (s.meta.error ? ` ${t("metaFail", { e: s.meta.error })}` : "") : t("sourceNew");
  $("lists-state").classList.toggle("old", !s.autoLists && Date.now() - at > 30 * 24 * 3600 * 1000);
  $("autoLists").checked = s.autoLists;

  const fresh = newLists(s);
  $("new-lists").hidden = !fresh.length;
  $("new-lists").lastElementChild.replaceChildren(...fresh.map(url => h("div", { class: "source" },
    h("span", { class: "info" }, h("b", {}, url.replace(/^https:\/\//, ""))),
    h("button", { onclick: e => {
      const granted = api.permissions.request({ origins: [sourceHostPattern(url)] }).catch(() => false);
      busy(e.target, async () => { if (await granted) { await saveSources([...s.sources, { url, on: true }]); await updateSources(); } });
    } }, t("add")))));

  // Datensparsame zuerst. Wer trainiert oder dazu nichts angibt, steht eingeklappt darunter.
  const found = suggestions(s);
  const good = found.filter(p => p.controlled || p.trains === false), rest = found.filter(p => !good.includes(p));
  $("found-box").hidden = !found.length;
  $("more-providers").hidden = !found.length;
  $("more-providers").textContent = t("moreProviders", { n: found.length });
  $("found").replaceChildren(...good.map(suggestion), ...(rest.length ? [h("details", {}, h("summary", {}, t("foundRest", { n: rest.length })), ...rest.map(suggestion))] : []));
}

function suggestion(p) {
  const facts = p.controlled ? t("pOpenrouter") : [p.keyless && t("noKeyNeeded"), p.trains === true ? t("trains") : p.trains === false ? t("claimTrain") : t("claimNone"), p.keeps === false && t("claimKeep")].filter(Boolean).join(" · ");
  const add = async on => {
    const provider = adopt(p, s);
    await save({ customProviders: [...s.customProviders, provider], ...(on && { on: { ...s.on, [provider.id]: true } }) });
    return provider;
  };
  return h("div", { class: "source" },
    h("span", { class: "info" }, h("b", {}, p.name), h("small", {}, `${p.baseUrl} · ${facts}`)),
    ...(p.about ? [link(p.about, t("info"))] : []),
    ...(p.keyless
      ? [h("button", { title: t("enableHint"), onclick: e => {
          const granted = askPermission(p);
          busy(e.target, async () => {
            if (!await granted) { status(t("noAccess", { p: p.name }), true); return; }
            await update([await add(true)]);
          });
        } }, t("enable"))]
      : [...(p.keyUrl ? [link(p.keyUrl, t("getKey"))] : []),
         h("button", { onclick: async () => {
           // Nur eintragen. Schlüssel und Browser-Freigabe folgen in der Anbieter-Karte.
           await add(false);
           renderAll();
           showTab("providers");
           const card = [...$("providers").querySelectorAll(".provider")].at(-1);
           card.scrollIntoView({ block: "center" });
           card.querySelector("input")?.focus();
         } }, t("setUp"))]));
}

$("source-form").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target;
  const url = new URL(form.url.value.trim()).href.replace(/\/$/, "");
  if (!url.startsWith("https://") || s.sources.some(x => x.url === url)) return;
  const granted = api.permissions.request({ origins: [sourceHostPattern(url)] }).catch(() => false);
  await busy(form.querySelector("button"), async () => {
    if (!await granted) { status(t("noAccess", { p: new URL(url).hostname }), true); return; }
    await saveSources([...s.sources, { url, on: true }]);
    form.reset();
    await updateSources();
    const d = s.sourceData[url];
    status(d?.error ? sourceError(d.error) : t("saved"), Boolean(d?.error));
  });
});
$("sources-reset").addEventListener("click", e => busy(e.target, async () => {
  await saveSources(metaOf(s).lists.map(url => ({ url, on: true })));
  await updateSources();
  status(t("saved"));
}));

/* ---------- Übrige Einstellungen ---------- */

if (/^https:\/\//.test(SOURCE_URL)) {
  $("source-link").href = SOURCE_URL;
  $("source-link").hidden = $("source-hint").hidden = false;
}
if (/^https:\/\//.test(DONATE_URL)) {
  $("support").hidden = false;
  $("support-link").href = DONATE_URL;
}

for (const id of ["tone", "length", "language", "instructions"]) {
  $(id).value = s[id];
  $(id).addEventListener("change", () => save({ [id]: $(id).value }));
}
$("signatureOn").checked = s.signatureOn;
$("signatureOn").addEventListener("change", () => save({ signatureOn: $("signatureOn").checked }));
$("signatureText").addEventListener("change", async () => {
  const text = $("signatureText").value.trim();
  await save({ signatureText: text === t("signDefault") ? "" : text });
  if (!text) $("signatureText").value = t("signDefault");
});
$("strict").checked = s.strict;
$("strict").addEventListener("change", async () => { await save({ strict: $("strict").checked }); renderAll(); });

const ALL_SITES = { origins: ["https://*/*", "http://*/*"] };
$("quick").checked = s.quick;
$("quick").addEventListener("change", async () => {
  if (!$("quick").checked) {
    await save({ quick: false });
    await api.permissions.remove(ALL_SITES).catch(() => {});
    return;
  }
  const granted = await api.permissions.request(ALL_SITES).catch(() => false);
  await save({ quick: true }, granted ? t("saved") : t("quickDenied"));
});

$("uiLanguage").addEventListener("change", async () => {
  await save({ uiLanguage: $("uiLanguage").value }, null);
  renderAll();
  status(t("saved"));
});

$("wipe").addEventListener("click", async () => {
  if (!confirm(t("wipeAsk"))) return;
  await api.permissions.remove(ALL_SITES).catch(() => {});
  await api.storage.local.clear();
  location.reload();
});

/* ---------- Zustimmung ---------- */

async function agree(useDefault, quickAccess) {
  await save({
    consent: { version: CONSENT_VERSION, at: new Date().toISOString() },
    signatureOn: $("consent-sign").checked
  }, null);
  $("signatureOn").checked = s.signatureOn;
  renderAll();
  scrollTo(0, 0);
  const quick = quickAccess ? await quickAccess : null; // null = nicht gewünscht
  if (quick) await save({ quick: true }, null);
  $("quick").checked = s.quick;
  await updateSources();
  // Neu installiert: gleich die aktuell empfohlenen Listen nehmen, falls sie von denen im Paket abweichen.
  if (!(await api.storage.local.get("sources")).sources) {
    const lists = metaOf(s).lists;
    const changed = lists.join() !== s.sources.map(x => x.url).join();
    await save({ sources: lists.map(url => ({ url, on: true })), sourcesVersion: SETTINGS_VERSION }, null);
    if (changed) await updateSources();
  }
  const ready = allProviders(s).filter(p => p.listed);
  await save({ on: { ...s.on, ...Object.fromEntries(ready.map(p => [p.id, useDefault])) } }, null);
  if (useDefault && !ready.length) status(s.meta?.error ? t("metaFail", { e: s.meta.error }) : t("autoNone"), true);
  if (useDefault && ready.length) await update(ready);
  if (useDefault && !$("status").classList.contains("bad")) status(t(TOUCH ? "cDoneTouch" : "cDone"), false, true);
  if (quick === false) status(`${$("status").textContent} ${t("quickDenied")}`, $("status").classList.contains("bad"), true);
}
// Beide Nachfragen müssen direkt im Klick starten.
const askQuick = () => $("consent-quick").checked ? api.permissions.request(ALL_SITES).catch(() => false) : null;
$("consent-go").addEventListener("click", () => {
  if (defaultRules(s).length) api.permissions.request({ origins: defaultRules(s).map(r => `https://${r.host}/*`) }).catch(() => false);
  agree(true, askQuick());
});
$("consent-own").addEventListener("click", () => agree(false, askQuick()));

function renderConsent() {
  const rules = defaultRules(s);
  const names = rules.map(r => r.name).join(", ");
  $("consent-default").hidden = $("consent-own").hidden = !rules.length;
  $("consent-own").textContent = t("cOwn", { p: names });
  $("consent-default").replaceChildren(h("span", {}, t("cDefault", { p: names })), " ",
    ...rules.flatMap(r => [...(r.terms ? [link(r.terms, `${t("terms")} ${r.name}`), " "] : []), ...(r.about ? [link(r.about, t("info")), " "] : [])]));
}

function renderAll() {
  translatePage();
  $("consent").hidden = hasConsent(s);
  $("settings").hidden = !hasConsent(s);
  renderConsent();
  renderProviders();
  renderModels();
  renderOwnForm();
  renderSources();
  $("support-link").textContent = `♥ ${t("support")}`;
}
renderAll();
