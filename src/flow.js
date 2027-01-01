// Datenfluss eines Modells: wird bei jedem Öffnen aus den Einstellungen, der tatsächlichen
// Anfrage (requestPlan) und den Live-Angaben des Anbieters abgeleitet, nichts ist je Modell fest hinterlegt.
//  - GET {Basis-URL}/models/{Modell}/endpoints  Server hinter einem Vermittler (OpenRouter und kompatible)
//  - GET {Basis-URL}/providers                  Land, Rechenzentren und Datenregeln dieser Server
import { api, requestPlan, isLocal, isOllamaCloud, isReady, policyOf, fetchDirectory, hostPattern, resolveModel } from "./core.js";
import { candidateUrls } from "./sources.js";
import { blockOf } from "./meta.js";
import { drawFlow, smallIcon } from "./flowgraph.js";

const hostOf = url => new URL(url).hostname;
const slug = v => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/* Welche Server stehen hinter dem Modell? null = der Anbieter nennt keine. */
export async function loadRoute({ provider, model }, s) {
  if (isLocal(provider)) return { servers: null };
  const allowed = await api.permissions.contains({ origins: [hostPattern(provider.baseUrl)] }).catch(() => false);
  if (!allowed) return { servers: null };
  const headers = !provider.openRouterStyle && s.keys[provider.id] ? { Authorization: `Bearer ${s.keys[provider.id]}` } : {};
  const path = model.id.split("/").map(x => encodeURIComponent(x).replace(/%3A/gi, ":")).join("/");
  try {
    const res = await fetch(`${provider.baseUrl}/models/${path}/endpoints`, { headers, credentials: "omit", signal: AbortSignal.timeout(12000) });
    const rows = res.ok ? (await res.json().catch(() => null))?.data?.endpoints : null;
    if (!Array.isArray(rows)) return provider.proxy ? { servers: [], error: String(res.status) } : { servers: null };
    const known = await fetchDirectory(provider, headers).catch(() => s.directory[provider.id]?.servers ?? []);
    const servers = new Map();
    for (const row of rows) {
      const name = String(row.provider_name ?? row.tag ?? "").slice(0, 80);
      const key = String(row.tag ?? "").split("/")[0];
      if (!name || servers.has(name)) continue;
      const info = known.find(k => k.slug && k.slug === key) ?? known.find(k => slug(k.name) === slug(name));
      servers.set(name, { ...info, name });
    }
    return { servers: [...servers.values()], at: Date.now() };
  } catch (e) {
    return provider.proxy ? { servers: [], error: e.name === "TimeoutError" ? "Timeout" : "–" } : { servers: null };
  }
}

/* Firmensitz eines direkt angesprochenen Anbieters über seine Domain im geladenen Verzeichnis nachschlagen. */
const domain = url => { const p = hostOf(url).split("."); return p.slice(p.at(-2)?.length <= 3 ? -3 : -2).join("."); };
function lookup(provider, s) {
  const mine = [provider.baseUrl, provider.privacy].filter(Boolean).map(domain);
  for (const [id, d] of Object.entries(s.directory)) {
    const hit = d.servers.find(x => x.privacy && mine.includes(domain(x.privacy)));
    if (hit) return { headquarters: hit.headquarters, datacenters: hit.datacenters, privacy: hit.privacy, from: id };
  }
  return {};
}

/* Reine Daten, damit die Darstellung austauschbar bleibt. true/false/null = ja/nein/keine Angabe. */
export function describeFlow({ provider, model }, s, route) {
  const listHosts = new Set(s.sources.filter(x => x.on && !blockOf(x.url, s)).map(x => hostOf(candidateUrls(x.url)[0])));

  const plan = requestPlan(provider, model, s);
  const own = isLocal(provider);
  if (!own) listHosts.add(hostOf(plan.url));
  const gateway = Array.isArray(route?.servers);
  const rules = policyOf(provider, s);
  const place = own || gateway ? {} : lookup(provider, s);
  const first = {
    name: provider.name, host: hostOf(plan.url), terms: provider.terms, about: provider.about, ...place,
    privacy: provider.privacy ?? place.privacy,
    headquarters: rules.headquarters ?? place.headquarters ?? null,
    datacenters: rules.datacenters.length ? rules.datacenters : place.datacenters ?? [],
    trains: model.trains === true ? true : rules.trains, keeps: rules.keeps, basis: rules.basis
  };

  let servers = null, excluded = [];
  if (gateway) {
    servers = route.servers.map(x => {
      const zdr = model.zdrBy?.includes(x.name);
      return {
        ...x,
        trains: plan.enforce ? false : model.trains === true || x.trains === true ? true : x.trains ?? null,
        keeps: plan.enforce || zdr ? false : x.keeps ?? null
      };
    });
    if (plan.enforce && model.zdrBy) {
      excluded = servers.filter(x => !model.zdrBy.includes(x.name)).map(x => x.name);
      servers = servers.filter(x => model.zdrBy.includes(x.name));
    }
  } else if (isOllamaCloud(provider, model)) {
    servers = [{ name: "Ollama Cloud", trains: null, keeps: null, privacy: "https://ollama.com/privacy" }];
  }
  return { own, listHosts: [...listHosts], plan, first, servers, excluded, route };
}

/* ---------- Darstellung ---------- */

export function openFlow(refs, s, t, h) {
  const dialog = document.getElementById("flow");
  const picks = refs.map(ref => resolveModel(ref, s)).filter(Boolean);
  const link = (href, key) => h("a", { href, target: "_blank", rel: "noreferrer" }, t(key));
  const date = at => new Date(at).toLocaleString(t.lang, { dateStyle: "medium", timeStyle: "short" });
  const regions = new Intl.DisplayNames([t.lang], { type: "region", fallback: "code" });
  const region = c => { try { return regions.of(c); } catch { return c; } };
  const verdict = (v, yes) => h("span", { class: v === true ? "v yes" : v === false ? "v no" : "v" }, v === true ? t(yes) : v === false ? t("fNo") : t("fNa"));

  function server(x) {
    const places = x.datacenters?.length ? x.datacenters.slice(0, 6).map(region).join(", ") + (x.datacenters.length > 6 ? " …" : "") : null;
    const fact = (key, value) => h("div", {}, h("dt", {}, t(key)), h("dd", {}, value));
    return h("div", { class: "server" },
      h("div", { class: "title" }, h("b", {}, x.name), h("span", { class: "links" },
        ...(x.about ? [link(x.about, "info")] : []), ...(x.terms ? [link(x.terms, "terms")] : []), ...(x.privacy ? [link(x.privacy, "privacyPolicy")] : []))),
      h("dl", {}, fact("fSeat", x.headquarters ? region(x.headquarters) : t("fNa")), fact("fCenters", places ?? t("fNa")),
        fact("fTrain", verdict(x.trains, "fMaybe")), fact("fKeep", verdict(x.keeps, "fYes"))));
  }

  /* Übersetzt den Datenfluss in das, was die Grafik zeigt. */
  function graph(pick, flow) {
    const { provider, model } = pick;
    const { first, servers } = flow;
    const last = s.lastRoutes[pick.ref];
    const fact = (key, v, yes) => ({ text: `${t(key)}: ${v === true ? t(yes) : v === false ? t("fNo") : t("fNa")}`, cls: v === true ? "bad" : v === false ? "good" : "sub", mark: v === true ? "!" : v === false ? "✓" : "?", rows: 1 });
    const facts = x => [fact("fTrain", x.trains, "fMaybe"), fact("fKeep", x.keeps, "fYes")];
    const here = { text: t("gHere"), cls: "good", mark: "✓", rows: 1 };
    const toRow = x => ({ name: x.name, sub: [...new Set([x.headquarters, ...(x.datacenters ?? [])].filter(Boolean))].slice(0, 3).map(region).join(", ") || t("gWhere"), facts: facts(x), last: last?.server === x.name });
    let rows, more = "";
    if (servers?.length) {
      const sorted = [...servers].sort((a, b) => (b.name === last?.server) - (a.name === last?.server));
      rows = sorted.slice(0, 4).map(toRow);
      if (sorted.length > 4) more = t("gMore", { n: sorted.length - 4 });
    } else if (servers) rows = [{ ...toRow({ name: last?.server ?? t("fOpen"), trains: model.trains ?? null, keeps: null }), sub: last?.model ?? t("gWhere"), last: Boolean(last?.server) }];
    else if (flow.own) rows = [{ name: first.name, sub: first.host, facts: [{ ...here, text: t("gOwn") }] }];
    else rows = [toRow(first)];
    const gateway = servers ? { name: first.name, host: first.host } : null;
    const lists = [...new Set(flow.listHosts.filter(x => x !== first.host).map(x => x.endsWith("githubusercontent.com") ? "GitHub" : x))];
    let n = 0;
    const num = { lists: lists.length ? ++n : 0, pick: ++n, send: ++n, forward: gateway ? ++n : 0, back: ++n };
    const legend = [[num.lists, "lLists", "list"], [num.pick, "lPick", "req"], [num.send, "lSend", "req"], [num.forward, "lForward", "req"], [num.back, "lBack", "ans"]].filter(x => x[0]);
    const alt = [t("gYou"), "{{name}}", ...(gateway ? [gateway.name] : []), rows.length > 1 || more ? t("fOneOf", { n: servers.length }) : rows[0].name].join(" → ");
    return { legend, data: { lists, own: flow.own, gateway, servers: rows, more, num, text: { alt, you: t("gYou"), browser: t("gBrowser"), device: t("fDevice"), lists: t("tabSources"), last: t("gLast") } } };
  }

  function render(pick, flow) {
    const { provider, model } = pick;
    const { first, servers, plan } = flow;
    const { data, legend } = graph(pick, flow);
    const map = h("div", { class: "flowmap" });
    let wide = null;
    watcher?.disconnect();
    watcher = new ResizeObserver(() => {
      const now = map.clientWidth >= 660;
      if (now !== wide) { wide = now; map.replaceChildren(drawFlow(data, wide)); }
    });
    watcher.observe(map);
    const legendList = h("ol", { class: "legend" }, ...legend.map(([n, key, kind]) => h("li", {}, h("span", { class: `n ${kind}`, "aria-hidden": "true" }, String(n)), t(key))));
    const sentKeys = [["dContent", "content"], ["dWish", "wish"], ["dTitle", "title"], ["dStyle", "style"], ...(plan.headers.Authorization ? [["dKey", "key"]] : []), ...(flow.own ? [] : [["dIp", "ip"]])];
    const sentRow = sentKeys.length ? [h("div", { class: "sent" }, h("b", {}, t("gSent")), ...sentKeys.map(([key, ic]) => h("span", { class: "tag" }, smallIcon(ic), t(key))))] : [];

    const steps = [];
    const step = (title, ...body) => steps.push(h("li", {}, h("b", {}, title), ...body.flat().filter(Boolean).map(x => typeof x === "string" ? h("p", {}, x) : x)));

    if (flow.listHosts.length) step(t("f1"), t("f1t", { list: flow.listHosts.join(", ") }));
    step(t("f2"), t("f2t"));
    {
      const { Authorization, ...headers } = plan.headers;
      step(t("f3"), t(flow.own ? "f3own" : "f3t", { host: first.host }),
        !flow.own && server(first),
        !flow.own && first.basis && h("small", {}, t(first.basis === "list" ? "fSrcList" : "fSrcBundled", { p: first.name })),
        first.from && h("small", {}, t("fSrcDir", { p: resolveName(first.from) })),
        h("details", {}, h("summary", {}, t("fTech")), h("pre", {}, [`POST ${plan.url}`,
          ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`), ...(Authorization ? ["Authorization: Bearer •••"] : []), "",
          JSON.stringify({ model: model.id, messages: ["…"], stream: true, ...plan.extras }, null, 2)].join("\n"))));
      if (servers) {
        const many = servers.length > 1;
        const text = isOllamaCloud(provider, model) ? t("f4cloud")
          : flow.route.error ? t("f4fail", { e: flow.route.error })
          : servers.length ? t(many ? "f4n" : "f4one", { p: first.name }) : t("f4none", { p: first.name });
        step(t("f4"), text, plan.enforce && t("fEnforced"),
          servers.length > 0 && h("div", { class: "servers" }, ...servers.map(server)),
          flow.excluded.length > 0 && t("f4out", { list: flow.excluded.join(", ") }),
          flow.route?.at && servers.length > 0 && h("small", {}, t("fSrc", { p: first.name, date: date(flow.route.at) })));
      } else if (!flow.own) step(t("f4"), t("f4direct", { p: first.name }));
    }
    const back = [...(servers ? [servers.length === 1 ? servers[0].name : t("fServer")] : []), first.name];
    step(t("f5"), t("f5t", { list: [...back, "{{name}}"].join(" → ") }));
    step(t("f6"), `${s.signatureOn ? `${t("f6sign")} ` : ""}${t("f6t")}`);

    const last = s.lastRoutes[pick.ref];
    return [map, legendList, ...sentRow,
      ...(flow.route?.error ? [h("p", { class: "box" }, t("f4fail", { e: flow.route.error }))] : []),
      ...(isReady(provider, s) ? [] : [h("p", { class: "soft" }, t("fNotReady", { p: provider.name }))]),
      h("details", { class: "words" }, h("summary", {}, t("gDetails")), h("ol", { class: "steps" }, ...steps),
        ...(last ? [h("p", { class: "soft" }, t("fLast", { date: date(last.at), list: [last.host, last.server, last.model].filter(Boolean).join(" → ") }))] : []))];
  }
  const resolveName = id => resolveModel(`${id}::x`, s)?.provider.name ?? id;

  let watcher = null;
  const body = h("div", { class: "flowbody" });
  let run = 0;
  async function show(i) {
    const mine = ++run;
    const pick = picks[i];
    title.textContent = t("flowOf", { m: `${pick.model.name} (${pick.provider.name})` });
    body.replaceChildren(h("p", { class: "soft", role: "status" }, t("fLoading")));
    const route = await loadRoute(pick, s);
    if (mine === run) body.replaceChildren(...render(pick, describeFlow(pick, s, route)));
  }
  const title = h("h2", { id: "flow-title" });
  // Automatik: die Modelle in ihrer Reihenfolge, zum Antippen
  const chips = picks.length > 1 ? picks.map((x, i) => h("button", { "aria-pressed": String(i === 0), onclick: () => { chips.forEach((c, j) => c.setAttribute("aria-pressed", String(i === j))); show(i); } }, `${i + 1}. ${x.model.name}`)) : [];
  const chooser = chips.length ? [h("div", { class: "chain" }, h("small", {}, t("fNext")), h("div", { class: "chips" }, ...chips))] : [];
  dialog.replaceChildren(h("div", { class: "head" }, title, h("button", { onclick: () => dialog.close() }, t("close"))), ...chooser, body);
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  dialog.onclose = () => { run++; watcher?.disconnect(); };
  dialog.showModal();
  return show(0);
}
