// Zeichnet den Datenfluss als SVG. Bekommt nur Daten (siehe flow.js) und kennt keine Anbieter.
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, ...children) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  n.append(...children);
  return n;
};
const p = (d, cls = "ico") => el("path", { d, class: cls });
const c = (cx, cy, r, cls = "ico") => el("circle", { cx, cy, r, class: cls });
const r = (x, y, width, height, rx, cls = "ico") => el("rect", { x, y, width, height, rx, class: cls });

/* Alle Symbole sind um den Nullpunkt gezeichnet, etwa 48 Einheiten groß. */
const ICONS = {
  user: () => [c(0, -9, 9), p("M-18 20c0-11 8-16 18-16s18 5 18 16z")],
  browser: () => [r(-28, -22, 56, 44, 6), p("M-28-11h56"), c(-22, -16.5, 1.4, "dot"), c(-17, -16.5, 1.4, "dot"),
    p("M-11-5h22a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-9l-6 5v-5h-7a4 4 0 0 1-4-4v-10a4 4 0 0 1 4-4z", "ico tint"), c(-5, 4, 2, "dot"), c(5, 4, 2, "dot")],
  list: () => [p("M-17-22h24l10 10v34h-34z"), p("M7-22v10h10"), c(-7, -8, 3), c(-7, 13, 3), c(7, 1, 3), p("M-7-5v15M-7 7c0-6 6-3 11-5")],
  gateway: () => [r(-26, -20, 52, 40, 20, "ico tint"), p("M-15 0h8l8-9h12M-7 0l8 9h12"), p("M9-13l5 4-5 4M9 5l5 4-5 4")],
  server: () => [-20, -6, 8].flatMap(y => [r(-18, y, 36, 12, 3), c(-11, y + 6, 1.6, "dot"), p(`M-4 ${y + 6}h15`)]),
  model: () => [r(-17, -17, 34, 34, 7, "ico tint"), p("M-9-17v-5M0-17v-5M9-17v-5M-9 17v5M0 17v5M9 17v5M-17-9h-5M-17 0h-5M-17 9h-5M17-9h5M17 0h5M17 9h5"),
    p("M-8-7L1 0-8 7M-8-7L1-8 9 0 1 8-8 7M1-8v16"), c(-8, -7, 2.4, "dot"), c(-8, 7, 2.4, "dot"), c(1, -8, 2.4, "dot"), c(1, 8, 2.4, "dot"), c(9, 0, 2.4, "dot")]
};
const icon = (name, x, y, scale = 1) => el("g", { transform: `translate(${x} ${y}) scale(${scale})` }, ...ICONS[name]());

/* Kleine Symbole für die Zeile „Gesendet“. */
const SMALL = {
  content: "M-7-9h9l5 5v13h-14zM-4-1h8M-4 3h8", wish: "M-8 8l2-6 9-9 4 4-9 9zM1-5l4 4", key: "M-8 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0M0 0h9M5 0v4M9 0v3",
  ip: "M0 9c-5-6-7-8-7-11a7 7 0 0 1 14 0c0 3-2 5-7 11zM-2.5-2a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0", style: "M-8-5h16M-8 0h11M-8 5h14", title: "M-7-7h14M0-7v15"
};
export const smallIcon = name => el("svg", { viewBox: "-11 -11 22 22", width: 18, height: 18, "aria-hidden": "true", class: "small" }, p(SMALL[name]));

function wrap(value, max, rows = 2) {
  const lines = [""];
  for (let part of String(value).split(/(?<=[\s./-])/)) {
    while (part.length > max) { if (lines.at(-1)) lines.push(""); lines[lines.length - 1] = part.slice(0, max); part = part.slice(max); lines.push(""); }
    if ((lines.at(-1) + part).trimEnd().length > max) lines.push("");
    lines[lines.length - 1] += part;
  }
  const out = lines.map(x => x.trim()).filter(Boolean);
  if (out.length > rows) { out.length = rows; out[rows - 1] = `${out[rows - 1].slice(0, max - 1)}…`; }
  return out;
}
/* Beschriftung aus Zeilen { text, cls, dot }. */
function label(x, y, items, { anchor = "middle", max = 20, width = 0 } = {}) {
  const g = el("g");
  for (const it of items.filter(i => i?.text)) {
    const fit = width ? Math.floor((width - (it.mark ? 15 : 0)) / (it.cls === "name" ? 8.2 : 6.5)) : max;
    for (const line of wrap(it.text, fit, it.rows ?? 2)) {
      if (it.mark) g.append(el("text", { x, y, class: `mark ${it.cls}` }, it.mark));
      g.append(el("text", { x: it.mark ? x + 15 : x, y, "text-anchor": anchor, class: it.cls ?? "" }, line));
      y += it.cls === "name" ? 17 : 15.5;
    }
  }
  return g;
}

/* Ein Pfeil: ruhige Linie, darüber wandernde Striche in Flussrichtung. */
const arrow = (d, kind) => el("g", { class: `arrow ${kind}` }, el("path", { d, class: "base", "marker-end": `url(#head-${kind})` }), el("path", { d, class: "run" }));
const badge = (n, x, y, kind) => el("g", { class: `num ${kind}` }, c(x, y, 10, ""), el("text", { x, y: y + 4.5, "text-anchor": "middle" }, String(n)));

/* g: { lists:[Text], own, gateway:{name,host}|null, servers:[{name,sub,facts:[{text,cls,mark}],last}], more, num:{…}, text:{…} } */
export function drawFlow(g, wide) {
  const W = wide ? 816 : 340;
  const single = g.servers.length === 1 && !g.more;
  const rowH = 92;
  const svg = el("svg", { class: "flowsvg", role: "img", "aria-label": g.text.alt });
  svg.append(el("defs", {}, ...["req", "ans", "list"].map(k => el("marker", { id: `head-${k}`, viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse", class: `head ${k}` }, p("M0 0L10 5 0 10z", "")))));
  const zones = el("g"), lines = el("g"), nodes = el("g"), nums = el("g");
  svg.append(zones, lines, nodes, nums);

  const rows = g.servers.length + (g.more ? 0.4 : 0);
  const user = wide ? 66 : 62, browser = wide ? 232 : 214;
  const top = g.lists.length ? 92 : 12;
  const cy = wide ? top + Math.max(82, rows * rowH / 2 + 8) : top + 72;
  const gate = g.gateway ? (wide ? { x: 414, y: cy } : { x: browser, y: cy + 158 }) : null;
  const serverX = wide ? (gate ? 540 : 470) : 58;
  const firstRow = wide ? cy - (rows - 1) * rowH / 2 : (gate ? gate.y + 128 : cy + 160);
  const bottom = Math.max(wide ? cy + 96 : 0, firstRow + (g.servers.length - 1) * rowH + (g.more ? 82 : 58));

  // Bereich „Dein Gerät“
  const inside = g.own && !g.gateway;
  const zone = wide
    ? { x: 8, y: top, w: (inside ? W - 8 : g.own ? 488 : 308) - 8, h: bottom - top }
    : { x: 8, y: top, w: W - 16, h: (inside ? bottom : g.own ? gate.y + 44 : cy + 66) - top };
  zones.append(r(zone.x, zone.y, zone.w, zone.h, 14, "zonebox"), el("text", { x: zone.x + 12, y: zone.y + 19, class: "zonetext" }, g.text.device));

  // Knoten
  nodes.append(icon("user", user, cy), label(user, cy + 40, [{ text: g.text.you, cls: "name" }]));
  nodes.append(icon("browser", browser, cy), label(browser, cy + 40, [{ text: g.text.browser, cls: "name" }]));
  if (gate) {
    const lines = [{ text: g.gateway.name, cls: "name" }, { text: g.gateway.host, cls: "sub" }];
    nodes.append(icon("gateway", gate.x, gate.y), wide ? label(gate.x, cy + 40, lines, { max: 19 }) : label(gate.x - 38, gate.y - 4, lines, { anchor: "end", max: 20 }));
  }
  g.servers.forEach((sv, i) => {
    const y = firstRow + i * rowH;
    const textX = serverX + (sv.device ? 34 : 74);
    if (!sv.device) nodes.append(icon("server", serverX, y));
    nodes.append(icon("model", sv.device ? serverX : serverX + 44, y, 0.9));
    const items = [{ text: sv.name, cls: "name" }, { text: sv.sub, cls: "sub", rows: 1 }, ...sv.facts];
    const width = W - textX - 4;
    const count = wrap(sv.name, Math.floor(width / 8.2)).length;
    nodes.append(label(textX, y - (count + items.length - 1) * 7.8 + 10, items, { anchor: "start", width }));
    if (sv.last) nodes.append(el("title", {}, g.text.last), c(serverX + 16, y - 21, 6, "last"));
  });
  if (g.more) nodes.append(label(serverX + 74, firstRow + g.servers.length * rowH - 34, [{ text: g.more, cls: "sub" }], { anchor: "start", max: 40 }));

  // Pfeile: hin und zurück nebeneinander
  const O = 7;
  const flat = (x1, x2, y) => lines.append(arrow(`M${x1} ${y - O}H${x2}`, "req"), arrow(`M${x2} ${y + O}H${x1}`, "ans"));
  flat(user + 24, browser - 34, cy);
  nums.append(badge(g.num.pick, (user + browser) / 2 - 5, cy - O - 15, "req"));
  if (g.lists.length) {
    nodes.append(icon("list", browser, 36, 0.95), label(browser + 30, 30, [{ text: g.text.lists, cls: "name" }, { text: g.lists.join(", "), cls: "sub", rows: wide ? 1 : 2 }], { anchor: "start", max: wide ? 60 : 14 }));
    lines.append(arrow(`M${browser} 62V${cy - 29}`, "list"));
    nums.append(badge(g.num.lists, browser - 17, 76, "list"));
  }
  const back = [];
  if (wide) {
    const from = gate ? gate.x + 32 : browser + 34;
    if (gate) {
      flat(browser + 34, gate.x - 32, cy);
      const mid = (Math.max(browser + 34, g.own ? 0 : zone.x + zone.w) + gate.x - 32) / 2;
      nums.append(badge(g.num.send, mid, cy - O - 15, "req"), badge(g.num.back, mid, cy + O + 15, "ans"));
    }
    g.servers.forEach((sv, i) => {
      const y = firstRow + i * rowH, x2 = serverX - (sv.device ? 28 : 24), m = (from + x2) / 2;
      const curve = o => `M${from} ${cy + o}C${m} ${cy + o} ${m} ${y + o} ${x2} ${y + o}`;
      const rev = o => `M${x2} ${y + o}C${m} ${y + o} ${m} ${cy + o} ${from} ${cy + o}`;
      const o = single ? O : 4;
      lines.append(arrow(curve(-o), single ? "req" : "req thin"), arrow(rev(o), single ? "ans" : "ans thin"));
    });
    const m = gate ? (from + serverX - 24) / 2 : (Math.max(from, zone.w === W - 16 ? 0 : zone.x + zone.w) + serverX - 24) / 2;
    if (gate) nums.append(badge(g.num.forward, from + 14, cy - O - 15, "req"));
    else nums.append(badge(g.num.send, m, cy - O - 15, "req"), badge(g.num.back, m, cy + O + 15, "ans"));
  } else {
        if (gate) {
      lines.append(arrow(`M${browser - O} ${cy + 63}V${gate.y - 24}`, "req"), arrow(`M${browser + O} ${gate.y - 24}V${cy + 63}`, "ans"));
      nums.append(badge(g.num.send, browser - O - 17, cy + 99, "req"), badge(g.num.back, browser + O + 17, cy + 99, "ans"));
    }
    const s0 = gate ? gate.y + 24 : cy + 63;
    const turn = firstRow - 62;
    g.servers.forEach((sv, i) => {
      const y = firstRow + i * rowH, end = serverX - (sv.device ? 28 : 24);
      const down = o => `M${browser + o} ${s0}V${turn + o}H${16 + o}V${y - o}H${end}`;
      const up = o => `M${end} ${y - o}H${16 + o}V${turn + o}H${browser + o}V${s0}`;
      lines.append(arrow(down(4), "req thin"), arrow(up(-4), "ans thin"));
    });
    if (gate) nums.append(badge(g.num.forward, 110, turn, "req"));
    else nums.append(badge(g.num.send, 130, turn, "req"), badge(g.num.back, 90, turn, "ans"));
  }
  const H = bottom + 8;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.style.maxWidth = `${W * 1.15}px`;
  return svg;
}
