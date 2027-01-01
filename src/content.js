// Wird erst in die Seite geladen, wenn du die Erweiterung dort benutzt.
(() => {
  if (globalThis.__fairresponse) return;
  globalThis.__fairresponse = true;

  const api = globalThis.browser ?? globalThis.chrome;
  const MAX_ITEM = 8000;
  const TOUCH = matchMedia("(pointer: coarse)").matches;

  const state = {
    open: false,
    picking: false,
    phase: "collect",   // collect | working | await | done | error
    items: [],          // { id, text, el?, range? }
    spent: false,       // Auswahl wurde schon beantwortet
    target: null,
    targetRange: null,
    model: null,
    answer: "",
    undo: null,
    request: null,
    signature: "",
    note: "",
    hint: "",
    doneAt: 0
  };
  let strings = {};
  const T = (key, params = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g, (all, k) => params[k] ?? all);
  const fullAnswer = () => state.answer + (state.answer && state.signature ? `\n\n${state.signature}` : "");
  let defaultModel = null; // Stand beim letzten Laden der Auswahl
  let menu = null;         // Verbindung zum Menü in der Symbolleiste, solange es offen ist
  const stash = new Map(); // ausgewählte Stellen dieser Seite, falls die Auswahl von einem anderen Tab zurückkommt
  let nextId = 1;
  let port = null;
  let pingTimer = null;

  /* ---------- Oberfläche (Shadow DOM, von der Seite getrennt) ---------- */

  const host = document.createElement("fairresponse-ui");
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  const root = host.attachShadow({ mode: "closed" });
  const css = `
    :host{--ink:#2d2326;--soft:#6d5b5f;--paper:#fff;--line:#e5d3d5;--field:#fbf5f5;--mark:#f8d9dc;--on-mark:#5a0a15;--main:#b70017;--on-main:#fff;--ring:#b70017;--bad:#8f4700}
    @media (prefers-color-scheme:dark){:host{--ink:#f6eeef;--soft:#c2afb2;--paper:#261b1d;--line:#4e3b3f;--field:#33262a;--mark:#f8d9dc;--on-mark:#5a0a15;--main:#ff8a94;--on-main:#3a0007;--ring:#ff8a94;--bad:#ffc27a}}
    *{box-sizing:border-box;margin:0;font:400 14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:normal}
    [hidden]{display:none!important}
    .box{position:fixed;border-radius:4px;pointer-events:none}
    .mark{background:rgba(183,0,23,.13);outline:2px solid #b70017}
    .hover{outline:2px dashed #b70017;background:rgba(183,0,23,.06)}
    .hover.off{outline-color:#4a4043;background:rgba(74,64,67,.14)}
    .badge{position:fixed;display:flex;align-items:center;gap:5px;height:24px;padding:0 8px;border:0;border-radius:12px;background:#b70017;color:#fff;font-weight:600;font-size:13px;cursor:pointer;pointer-events:auto}
    .badge:hover{background:#4a4043;color:#fff}
    .bar{position:fixed;right:12px;top:8px;width:min(440px,calc(100vw - 24px));padding:4px 4px 8px 12px;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:0 6px 22px rgba(10,18,28,.25);pointer-events:auto}
    .row{display:flex;align-items:center;gap:4px}
    .status{flex:1;min-width:0;font-weight:650}
    .hint{margin-top:3px;padding-right:8px;font-size:13px;color:var(--soft);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .error{color:var(--bad)}
    svg{display:block;width:18px;height:18px;margin:auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
    button{cursor:pointer;color:inherit}
    button:focus-visible{outline:2px solid var(--ring);outline-offset:1px}
    .icon{flex:none;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;color:var(--soft)}
    .icon:hover{background:var(--field);color:var(--ink)}
    .main{flex:none;height:32px;padding:0 12px;border:0;border-radius:8px;background:var(--main);color:var(--on-main);font-weight:600;white-space:nowrap}
    .main:hover{filter:brightness(1.1)}
    @media (pointer:coarse){
      .main{height:44px;padding:0 14px;font-size:15px}
      .icon{width:44px;height:44px}
      svg{width:21px;height:21px}
      .badge{height:32px;padding:0 11px;border-radius:16px;font-size:15px}
    }
    /* Smartphone: am unteren Rand */
    .bar.sheet{left:0;right:auto;top:auto;bottom:0;border-width:1px 0 0;border-radius:16px 16px 0 0;padding:8px 8px calc(8px + env(safe-area-inset-bottom)) 14px}
  `;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch {
    // Firefox erlaubt das in Erweiterungs-Skripten nicht, dort geht ein style-Element.
    const style = document.createElement("style");
    style.textContent = css;
    root.append(style);
  }

  const h = (tag, props = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), e => { if (e.isTrusted) v(e); });
      else if (k in el) el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...children);
    return el;
  };

  // Symbole statt Text, als Linien gezeichnet. Der Name steht als Hinweis und für Vorleseprogramme dabei.
  const ICONS = {
    undo: "M9 5 4 10l5 5M4 10h10.5a5 5 0 0 1 0 10H11",
    copy: "M9 9h11v11H9zM6 15H4V4h11v2",
    pause: "M9 6v12M15 6v12",
    resume: "M8 5l11 7-11 7z",
    bigger: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
    close: "M6 6l12 12M18 6 6 18"
  };
  function icon(name) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return svg;
  }
  const label = (el, text) => { el.title = text; el.setAttribute("aria-label", text); return el; };
  const tool = (name, text, onclick, disabled = false) => label(h("button", { class: "icon", onclick, disabled }, icon(name)), text);

  const marks = h("div");
  const hover = h("div", { class: "box hover", hidden: true });
  /* Das Menü gibt es nur einmal, in der Symbolleiste (popup.js). In der Seite stehen nur die Markierungen
     und diese eine Zeile, solange etwas ausgewählt oder eine Antwort unterwegs ist und das Menü zu ist. */
  const bar = h("section", { class: "bar", role: "status", "aria-label": "{{name}}" });
  root.append(marks, hover, bar);

  // Auf Touch-Geräten am sichtbaren Ausschnitt ausrichten: So bleibt die Zeile auch bei offener
  // Bildschirmtastatur, beim Zoomen und auf Seiten ohne Mobilansicht ganz und lesbar zu sehen.
  function fit() {
    const v = window.visualViewport;
    const style = bar.style;
    const wide = v ? v.width * v.scale : innerWidth;
    const sheet = wide <= 600;
    bar.classList.toggle("sheet", sheet);
    if (!v || !(TOUCH || sheet)) { style.transform = style.width = ""; return; }
    const box = host.getBoundingClientRect(); // Bezugsfläche von position:fixed
    const x = sheet ? v.offsetLeft : v.offsetLeft + v.width - box.width;
    const y = sheet ? v.offsetTop + v.height - box.height : v.offsetTop;
    style.transformOrigin = sheet ? "0 100%" : "100% 0";
    style.transform = `translate(${x}px,${y}px) scale(${1 / v.scale})`;
    style.width = sheet ? `${wide}px` : "";
  }
  window.visualViewport?.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("scroll", fit);
  addEventListener("resize", fit, { passive: true });

  const wider = () => {
    const last = state.items.at(-1);
    const el = TOUCH && state.picking && last?.el && parentOf(last.el);
    return el && el !== document.body && el !== document.documentElement ? el : null;
  };
  function bigger() {
    const el = wider();
    if (!el) return;
    state.items.pop();
    addItem({ text: textOf(el), el });
    refresh();
  }

  function render() {
    const { phase, items, target } = state;
    const n = items.length;
    state.heading = {
      collect: n === 0 ? T("what") : n === 1 ? T("one") : T("many", { n }),
      working: T("working"),
      inserting: T("ready"),
      await: T("ready"),
      done: T("inserted"),
      error: T("failed")
    }[phase];
    if (phase === "collect") {
      state.hint = n && target ? T("hintInto", { field: fieldName(target) })
        : n ? T("hintField")
        : state.picking ? T(TOUCH ? "hintPickTouch" : "hintPick") : T("hintPaused");
    }
    if (phase === "await") state.hint = T("hintClick");
    if (phase === "done") state.hint = state.signature ? T("hintCheck") : `${T("hintCheck")} ${T("hintDisclose")}`;
    show();
  }
  const say = text => { state.hint = text; show(); };

  let fade = 0;
  function show() {
    const { phase, items } = state;
    const n = items.length;
    menu?.postMessage({
      open: state.open, phase, picking: state.picking, heading: state.heading, hint: state.hint,
      items: items.map(i => ({ id: i.id, text: i.text.slice(0, 400) })),
      answer: fullAnswer(), undo: Boolean(state.undo), action: state.errorAction ?? null,
      note: state.note, model: state.model, standard: defaultModel, wider: Boolean(wider()),
      // Worum geht es beim Öffnen des Menüs?
      busy: state.open && (phase !== "done" || Date.now() - state.doneAt < 60000),
      marked: !state.open && Boolean(markedText())
    });
    report();
    clearTimeout(fade);
    if (!state.open) { host.remove(); return; }
    if (!host.isConnected) document.documentElement.append(host);
    fit();
    bar.hidden = Boolean(menu);
    const buttons = {
      collect: () => state.touchSel
        ? [button(T("useSel"), () => { addItem(state.touchSel); state.touchSel = null; clearSelection(); refresh(); })]
        : [...(wider() ? [tool("bigger", T("bigger"), bigger)] : []),
           tool(state.picking ? "pause" : "resume", T(state.picking ? "pause" : "resume"), () => setPicking(!state.picking)),
           ...(n ? [button(T("answer"), () => reply("new"))] : [])],
      await: () => [tool("copy", T("copy"), copy)],
      done: () => state.undo ? [tool("undo", T("undo"), () => undoInsert())] : [],
      error: () => [...(state.errorAction === "options" ? [button(T("settings"), () => api.runtime.sendMessage({ type: "options" }))] : []), button(T("retry"), () => reply("new"))]
    }[phase]?.() ?? [];
    bar.replaceChildren(
      h("div", { class: "row" }, h("p", { class: "status" }, state.heading), ...buttons,
        tool("close", T(phase === "working" ? "cancel" : "close"), phase === "working" ? cancel : close)),
      h("p", { class: phase === "error" ? "hint error" : "hint" }, state.hint));
    // Nach dem Einfügen räumt sich die Zeile selbst weg. Das Menü kennt die Antwort weiterhin.
    if (phase === "done" && !menu) fade = setTimeout(() => host.remove(), 10000);
  }

  // Zahl am Symbol, und es gibt immer nur eine Auswahl: Eine in einem anderen Tab endet, sobald hier eine beginnt.
  let reported = "";
  function report() {
    const on = state.open && state.phase !== "done";
    const now = on ? String(state.items.length) : "";
    if (now === reported) return;
    reported = now;
    api.runtime.sendMessage({ type: "active", on, n: state.items.length }).catch?.(() => {});
  }

  const button = (text, onclick) => h("button", { class: "main", onclick }, text);
  function refresh() { render(); drawMarks(); }

  function open() {
    state.open = true;
    for (const doc of docs()) watch(doc);
  }

  function close() {
    cancelPort();
    Object.assign(state, { open: false, items: [], phase: "collect", answer: "", undo: null, target: null, targetRange: null, spent: false, note: "", askField: false });
    setPicking(false);
    drawMarks();
    show();
  }
  addEventListener("pagehide", () => { if (state.open) close(); });

  function newCollection() {
    Object.assign(state, { items: [], phase: "collect", answer: "", undo: null, spent: false, note: "" });
    setPicking(true);
  }

  async function loadStrings() {
    const m = await api.runtime.sendMessage({ type: "models" });
    strings = m.strings;
    if (!state.open || !state.model || m.current !== defaultModel) state.model = m.current;
    defaultModel = m.current;
  }

  /* ---------- Markierungen über der Seite ---------- */

  function place(box, r, pad = 2) {
    box.style.left = `${r.left - pad}px`;
    box.style.top = `${r.top - pad}px`;
    box.style.width = `${r.width + pad * 2}px`;
    box.style.height = `${r.height + pad * 2}px`;
  }

  /* Mails stecken oft in einem eingebetteten Dokument derselben Website. Auch dort lässt sich auswählen. */
  function docs() {
    const out = [document];
    for (const d of out) {
      for (const f of d.querySelectorAll("iframe,frame")) {
        try { if (f.contentDocument?.body && out.length < 40) out.push(f.contentDocument); } catch { /* fremde Herkunft */ }
      }
    }
    return out;
  }
  // Lage und sichtbarer Ausschnitt eines eingebetteten Dokuments im Fenster
  function viewOf(doc) {
    const v = { x: 0, y: 0, left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const chain = [];
    try { for (let w = doc.defaultView; w && w !== window && w.frameElement; w = w.parent) chain.unshift(w.frameElement); } catch { /* fremde Herkunft */ }
    for (const f of chain) {
      const r = f.getBoundingClientRect();
      v.x += r.left + f.clientLeft;
      v.y += r.top + f.clientTop;
      v.left = Math.max(v.left, v.x); v.top = Math.max(v.top, v.y);
      v.right = Math.min(v.right, v.x + f.clientWidth); v.bottom = Math.min(v.bottom, v.y + f.clientHeight);
    }
    return v;
  }
  function inWindow(doc, rects) {
    if (doc === document) return rects;
    const v = viewOf(doc);
    return rects.map(r => {
      const left = Math.max(r.left + v.x, v.left), top = Math.max(r.top + v.y, v.top);
      const right = Math.min(r.right + v.x, v.right), bottom = Math.min(r.bottom + v.y, v.bottom);
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }).filter(r => r.width > 1 && r.height > 1);
  }

  function rectsOf(item) {
    if (item.el) return item.el.isConnected ? inWindow(item.el.ownerDocument, [item.el.getBoundingClientRect()]) : [];
    if (item.range) return inWindow(item.range.startContainer.ownerDocument ?? document, [...item.range.getClientRects()].filter(r => r.width > 1 && r.height > 1).slice(0, 80));
    return [];
  }

  function drawMarks() {
    if (state.spent || !state.open) { marks.replaceChildren(); return; }
    const out = [];
    state.items.forEach((item, i) => {
      const rects = rectsOf(item);
      if (!rects.length) return;
      for (const r of rects) {
        const box = h("div", { class: "box mark" });
        place(box, r, item.el ? 2 : 0);
        out.push(box);
      }
      const badge = h("button", { class: "badge", title: T("deselect", { n: i + 1 }), "aria-label": T("deselect", { n: i + 1 }), onclick: () => removeItem(item.id) }, String(i + 1), "✕");
      badge.style.left = `${Math.max(2, Math.min(innerWidth - 50, rects[0].left - 6))}px`;
      badge.style.top = `${rects[0].top - 21}px`;
      out.push(badge);
    });
    marks.replaceChildren(...out);
  }

  let frame = 0;
  const scheduleDraw = () => {
    if (!state.open || !state.items.length || frame) return;
    frame = requestAnimationFrame(() => { frame = 0; hover.hidden = true; drawMarks(); });
  };
  addEventListener("scroll", scheduleDraw, { capture: true, passive: true });
  addEventListener("resize", scheduleDraw, { passive: true });
  new ResizeObserver(scheduleDraw).observe(document.documentElement);

  /* ---------- Auswählen und Abwählen ---------- */

  const TEXT_TAGS = new Set(["P", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "BR", "H1", "H2", "H3", "H4", "H5", "H6", "SPAN", "A", "B", "I", "EM", "STRONG", "CODE", "IMG", "HR", "DIV", "FIGURE", "TIME"]);
  const textOf = el => (el.innerText ?? el.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
  const parentOf = el => el.parentElement ?? (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null);

  function blockAt(node, larger) {
    let el = node?.nodeType === 1 ? node : node?.parentElement;
    const stop = e => !e || e === e.ownerDocument.body || e === e.ownerDocument.documentElement;
    while (!stop(el) && (/^inline/.test(getComputedStyle(el).display) || getComputedStyle(el).display === "contents" || !textOf(el))) el = parentOf(el);
    if (stop(el)) return null;
    // Mehrere Absätze desselben Kommentars gehören zusammen: hochgehen, solange nur Text dazukommt.
    for (let p = parentOf(el); !stop(p) && !/^(ARTICLE|MAIN|SECTION|BODY|TABLE|TR|FORM)$/.test(p.tagName); p = parentOf(p)) {
      const onlyText = [...p.children].every(c => TEXT_TAGS.has(c.tagName)) &&
        !p.querySelector("button,input,textarea,select,form,article,[contenteditable],[role=button],[role=article]");
      if (!onlyText || p.children.length > 12 || textOf(p).length > 1500) break;
      // Reihen gleichartiger Container (z. B. Kommentar-Liste) nicht zusammenfassen.
      const containers = [...p.children].filter(c => /^(DIV|LI)$/.test(c.tagName) && textOf(c));
      if (containers.length > 1) break;
      el = p;
    }
    if (larger) {
      const p = parentOf(el);
      if (!stop(p)) el = p;
    }
    return el;
  }

  /* Fließtext ohne eigenen Absatz, etwa eine Nur-Text-Mail: alles zwischen zwei Blöcken. */
  function flowAt(doc, x, y) {
    const p = doc.caretPositionFromPoint?.(x, y);
    let n = p ? p.offsetNode : doc.caretRangeFromPoint?.(x, y)?.startContainer;
    if (n?.nodeType !== 3 || !n.data.trim()) return null;
    const inline = e => e && (e.nodeType !== 1 || e.localName === "br" || /^(inline|contents)/.test(getComputedStyle(e).display));
    while (n.parentElement && n.parentElement !== doc.body && inline(n.parentElement)) n = n.parentElement;
    let first = n, last = n;
    while (inline(first.previousSibling)) first = first.previousSibling;
    while (inline(last.nextSibling)) last = last.nextSibling;
    const range = doc.createRange();
    range.setStartBefore(first);
    range.setEndAfter(last);
    const copy = range.cloneContents();
    for (const br of copy.querySelectorAll("br")) br.replaceWith("\n");
    const text = copy.textContent.replace(/\n{3,}/g, "\n\n").trim();
    return text ? { text, range } : null;
  }

  /* Was liegt unter dem Zeiger? x und y gelten im Dokument des Elements. */
  function contentAt(node, x, y, larger) {
    const el = blockAt(node, larger);
    const whole = el && textOf(el);
    if (!larger) {
      const flow = flowAt(node.ownerDocument, x, y);
      // Steht loser Text neben großen Blöcken, ist nur er gemeint und nicht der ganze Behälter.
      if (flow && (!el || (flow.text.length < whole.length * 0.7 && within(el, flow.range.startContainer) && flow.range.startContainer === el))) return flow;
    }
    return el ? { text: whole, el } : null;
  }

  /* ---------- Zitate in Antwortfeldern, z. B. die Mail, auf die man gerade antwortet ---------- */

  function isQuote(el) {
    if (el.localName === "blockquote" || /(^|[\s_-])(quote|quoted|cite)([\s_-]|$)/i.test(el.getAttribute("class") ?? "")) return true;
    const c = getComputedStyle(el); // Strich am linken Rand
    return parseFloat(c.borderLeftWidth) >= 1 && parseFloat(c.borderRightWidth) === 0 && parseFloat(c.borderTopWidth) === 0 && parseFloat(c.paddingLeft) > 0;
  }
  function quoteAt(node, field) {
    for (let el = node?.nodeType === 1 ? node : node?.parentElement; el && el !== field && field.contains(el); el = el.parentElement) if (isQuote(el) && textOf(el)) return el;
    return null;
  }
  const INTRO = /^.*(schrieb|wrote|a écrit|escribió|ha scritto)\b.*:[ \t]*$|^-{2,}.*(Ursprüngliche|Original|Weitergeleitete|Forwarded).*$/im;

  /* Das Zitat in einem Textfeld: als Element, sonst als Text nach „Am … schrieb …:“ oder hinter „>“. */
  function quoteIn(field) {
    if (field.isContentEditable || field.localName === "body") {
      const el = [...field.querySelectorAll("blockquote,div,section")].find(e => isQuote(e) && textOf(e).length > 2);
      if (el) return { text: textOf(el), el };
    }
    const text = field.value ?? textOf(field);
    const marked = text.split("\n").filter(l => /^\s*>/.test(l)).map(l => l.replace(/^\s*>[> ]?/, "")).join("\n").trim();
    if (marked) return { text: marked, at: text.search(/^\s*>/m) };
    const intro = INTRO.exec(text);
    const rest = intro ? text.slice(intro.index + intro[0].length).trim() : "";
    return rest ? { text: rest, at: intro.index } : null;
  }

  /* Markierter Text in einem Textfeld */
  function markedIn(field) {
    if (field.value !== undefined) {
      const text = field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0).trim();
      return text.length > 2 ? { text } : null;
    }
    const sel = field.ownerDocument.getSelection();
    const text = sel?.rangeCount && !sel.isCollapsed && field.contains(sel.anchorNode) ? sel.toString().trim() : "";
    return text.length > 2 ? { text, range: sel.getRangeAt(0).cloneRange() } : null;
  }

  /* Die Antwort soll das Zitat nicht überschreiben: Schreibmarke an den Anfang des Feldes. */
  function caretToTop(field) {
    state.target = field;
    if (field.value !== undefined) { field.setSelectionRange(0, 0); return; }
    const range = field.ownerDocument.createRange();
    const first = field.firstElementChild;
    if (first && !isQuote(first) && !field.firstChild.data?.trim() && /^(div|p)$/.test(first.localName)) range.selectNodeContents(first);
    else range.selectNodeContents(field);
    range.collapse(true);
    const sel = field.ownerDocument.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    state.targetRange = range.cloneRange();
  }
  // Steht die Schreibmarke im Zitat oder dahinter?
  function caretInQuote(field, quote) {
    if (field.value !== undefined) return quote.at !== undefined && field.selectionStart >= quote.at;
    const r = state.targetRange;
    return !r || Boolean(quoteAt(r.startContainer, field)) || (quote.el ? quote.el.compareDocumentPosition(r.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING : true);
  }

  const within = (el, node) => { for (let n = node; n; n = n.parentNode ?? n.host) if (n === el) return true; return false; };

  function itemAt(node) {
    return state.items.find(it => it.el ? within(it.el, node) : false);
  }
  function rangeItemAtPoint(x, y) {
    return state.items.find(it => it.range && rectsOf(it).some(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom));
  }

  function addItem(item) {
    if (state.spent) Object.assign(state, { items: [], spent: false, answer: "", undo: null });
    item.text = item.text.slice(0, MAX_ITEM);
    if (!item.text || state.items.some(i => i.text === item.text && !item.el)) return;
    if (item.el) state.items = state.items.filter(i => !(i.el && within(item.el, i.el)));
    item.id = nextId++;
    item.key ??= crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    stash.set(item.key, item);
    state.items.push(item);
    if (state.phase !== "working") state.phase = "collect";
  }

  function removeItem(id) {
    state.items = state.items.filter(i => i.id !== id);
    if (state.phase === "error") state.phase = "collect";
    refresh();
  }

  function selectionItem() {
    for (const doc of docs()) {
      const sel = doc.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) continue;
      const text = sel.toString().trim();
      if (text) return { text, range: sel.getRangeAt(0).cloneRange() };
    }
    return null;
  }
  const clearSelection = () => { for (const doc of docs()) doc.getSelection()?.removeAllRanges(); };

  function setPicking(on) {
    state.picking = on;
    hover.hidden = true;
    // iOS meldet Tippen auf gewöhnlichen Text nur, wenn der Zeiger „pointer“ ist.
    for (const doc of docs()) {
      doc.documentElement.style.cursor = on ? (TOUCH ? "pointer" : "crosshair") : "";
      if (on) watch(doc);
    }
    state.touchSel = null;
    if (on && ["done", "error", "await"].includes(state.phase)) state.phase = "collect";
    if (state.open) refresh();
  }

  const ours = e => e.composedPath().includes(host);
  const nodeOf = e => e.composedPath()[0];
  const active = e => state.open && state.picking && state.phase !== "working" && !ours(e);

  const pointOf = (e, doc) => { const v = viewOf(doc); return [e.clientX + v.x, e.clientY + v.y]; };

  function onMove(e) {
    if (!active(e)) { hover.hidden = true; return; }
    const node = nodeOf(e);
    if (e.buttons || !node.ownerDocument) { hover.hidden = true; return; }
    if (/^i?frame$/.test(node.localName)) { try { if (node.contentDocument) watch(node.contentDocument); } catch { /* fremde Herkunft */ } }
    const field = editableOf(node);
    const existing = rangeItemAtPoint(...pointOf(e, node.ownerDocument)) ?? itemAt(node);
    const quote = field && !existing ? quoteAt(node, field) : null;
    const item = existing ?? (field ? quote && { el: quote } : contentAt(node, e.clientX, e.clientY, e.shiftKey));
    const rects = item ? (item.range && !existing ? inWindow(node.ownerDocument, [item.range.getBoundingClientRect()]) : rectsOf(item)) : [];
    hover.hidden = !rects.length;
    hover.classList.toggle("off", Boolean(existing));
    if (rects.length) place(hover, rects[0]);
  }

  // Umschalt+Klick würde sonst eine Textauswahl aufziehen.
  function onDown(e) {
    if (active(e) && e.button === 0 && e.shiftKey && !editableOf(nodeOf(e))) e.preventDefault();
  }

  function onClick(e) {
    if (!active(e) || e.button !== 0 || !e.isTrusted) return;
    const node = nodeOf(e);
    if (!node.ownerDocument) return;
    const existing = rangeItemAtPoint(...pointOf(e, node.ownerDocument)) ?? itemAt(node);
    const field = editableOf(node);
    if (field) {
      // Textfelder bleiben normal bedienbar und werden zum Ziel. Auswählen lassen sich darin
      // markierter Text und Zitate.
      const marked = markedIn(field);
      const quote = marked ? null : quoteAt(node, field);
      if (!marked && !quote) {
        const plain = field.value !== undefined && !state.items.length ? quoteIn(field) : null;
        if (!plain) return;
        addItem({ text: plain.text });
        if (field.selectionStart >= plain.at) caretToTop(field);
      } else {
        if (existing && !marked) removeItem(existing.id);
        else addItem(marked ?? { text: textOf(quote), el: quote });
        caretToTop(field);
      }
      hover.hidden = true;
      refresh();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();

    const selected = e.shiftKey ? null : selectionItem();
    state.touchSel = null;
    if (selected) {
      addItem(selected);
      clearSelection();
    } else {
      if (existing) { removeItem(existing.id); hover.hidden = true; return; }
      const item = contentAt(node, e.clientX, e.clientY, e.shiftKey);
      if (item) addItem(item);
    }
    hover.hidden = true;
    refresh();
  }

  /* Ereignisse eines Dokuments beobachten, auch eingebetteter. Ohne offenes Fenster geschieht nichts. */
  const watched = new WeakSet();
  function watch(doc) {
    const w = doc.defaultView;
    if (!w || watched.has(doc)) return;
    watched.add(doc);
    for (const type of ["pointerdown", "pointerup", "keydown"]) w.addEventListener(type, touch, { capture: true, passive: true });
    w.addEventListener("mousemove", onMove, { capture: true, passive: true });
    w.addEventListener("mousedown", onDown, true);
    w.addEventListener("click", onClick, true);
    if (doc === document) return;
    w.addEventListener("scroll", scheduleDraw, { capture: true, passive: true });
    w.addEventListener("pointerup", e => { if (editableOf(nodeOf(e))) checkField(); }, true);
    doc.addEventListener("selectionchange", () => { if (state.open) saveRange(); });
    doc.documentElement.addEventListener("mouseleave", () => { hover.hidden = true; });
  }
  // Neu geladene Rahmen, z. B. nach dem Öffnen der nächsten Mail
  document.addEventListener("load", e => { if (state.picking && /^i?frame$/.test(e.target.localName ?? "")) setPicking(true); }, true);

  addEventListener("keydown", e => {
    if (e.key !== "Escape" || !state.open || !state.picking) return;
    e.stopPropagation();
    setPicking(false);
  }, true);

  /* ---------- Textfeld finden ---------- */

  function editableOf(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el || el === host) return null;
    if (el.ownerDocument.designMode === "on") return el.ownerDocument.body;
    if (el.localName === "textarea") return el.readOnly || el.disabled ? null : el;
    if (el.localName === "input") return /^(text|url|tel)$/.test(el.type) && !el.readOnly && !el.disabled ? el : null;
    if (!el.isContentEditable) return null;
    let top = el;
    while (top.parentElement?.isContentEditable) top = top.parentElement;
    return top;
  }

  function focusedField() {
    let a = document.activeElement;
    for (let i = 0; a && i < 20; i++) {
      if (a === host) return null;
      if (a.shadowRoot?.activeElement) { a = a.shadowRoot.activeElement; continue; }
      if (a.localName === "iframe") {
        let inner = null;
        try { inner = a.contentDocument?.activeElement; } catch { /* fremde Herkunft */ }
        if (!inner) return null;
        a = inner; continue;
      }
      break;
    }
    return editableOf(a);
  }

  // Gibt es genau ein sichtbares großes Textfeld, ist klar, wohin die Antwort soll.
  function onlyField() {
    const seen = new Set();
    for (const el of document.querySelectorAll("textarea,[contenteditable]")) {
      const f = editableOf(el);
      if (!f) continue;
      const r = f.getBoundingClientRect();
      if (r.width > 80 && r.height > 15 && getComputedStyle(f).visibility !== "hidden") seen.add(f);
    }
    return seen.size === 1 ? [...seen][0] : null;
  }

  // Merkt sich quick.js: das zuletzt benutzte Textfeld, auch wenn danach Text markiert wurde.
  function recentField() {
    const f = editableOf(globalThis.__fairresponseField);
    return f?.isConnected && f.getClientRects().length ? f : null;
  }

  function fieldName(el) {
    const label = el.getAttribute("aria-label") || el.placeholder || el.labels?.[0]?.innerText || el.getAttribute("data-placeholder") || "";
    const short = label.replace(/\s+/g, " ").trim().slice(0, 40);
    return short ? `“${short}”` : T("someField");
  }

  function setTarget(el) {
    state.target = el;
    state.targetRange = null;
    saveRange();
  }

  function saveRange() {
    const el = state.target;
    if (!el || !el.isContentEditable) return;
    const sel = el.getRootNode().getSelection?.() ?? el.ownerDocument.getSelection();
    if (sel?.rangeCount && el.contains(sel.getRangeAt(0).commonAncestorContainer)) state.targetRange = sel.getRangeAt(0).cloneRange();
  }
  let selTimer = 0;
  document.addEventListener("selectionchange", () => {
    if (!state.open) return;
    saveRange();
    if (!TOUCH || !state.picking) return;
    // Mit den Anfassern markierter Text wird über einen Knopf übernommen. Die Verzögerung
    // hält ihn sichtbar, wenn das Antippen die Markierung aufhebt.
    clearTimeout(selTimer);
    selTimer = setTimeout(() => {
      const item = selectionItem();
      const next = item && !editableOf(item.range.commonAncestorContainer) ? item : null;
      if (Boolean(next) === Boolean(state.touchSel)) { state.touchSel = next; return; }
      state.touchSel = next;
      if (state.phase === "collect") render();
    }, 400);
  });

  // Auch beim Schließen des Menüs bekommt das Feld den Fokus zurück. Eingefügt wird nur nach einem Klick oder Tab.
  let touched = 0;
  const touch = e => { if (e.isTrusted && !ours(e) && (e.type !== "keydown" || e.key === "Tab")) touched = Date.now(); };
  let focusTimer = 0;
  const checkField = () => {
    if (!state.open || state.phase === "done") return;
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      const f = focusedField();
      if (!f) return;
      if (f !== state.target) setTarget(f); else saveRange();
      if (state.phase === "await" && Date.now() - touched < 1000) insertAnswer();
      else if (state.phase === "collect") render();
    }, 120);
  };
  watch(document);
  addEventListener("focusin", e => { if (!ours(e)) checkField(); }, true);
  addEventListener("pointerup", e => { if (!ours(e) && editableOf(nodeOf(e))) checkField(); }, true);
  addEventListener("blur", e => { if (e.target === window) checkField(); }); // Fokus ging in ein iframe

  /* ---------- Antwort erzeugen ---------- */

  function cancelPort() {
    clearInterval(pingTimer);
    port?.disconnect();
    port = null;
  }
  function cancel() {
    cancelPort();
    state.phase = "collect";
    refresh();
  }

  async function reply(mode) {
    let previous = "";
    if (mode === "new") {
      if (!state.items.length) return;
      if (!menu) await loadStrings(); // Standardmodell inzwischen geändert?
      state.request = { items: state.items.map(i => i.text), title: document.title };
    } else {
      previous = state.answer;
      if (state.undo) await undoInsert({ silent: true });
    }
    const request = { ...state.request, note: state.note, model: state.model, mode, previous };

    cancelPort();
    setPicking(false);
    state.phase = "working";
    state.answer = "";
    state.hint = T("connecting");
    refresh();

    const p = port = api.runtime.connect({ name: "generate" });
    pingTimer = setInterval(() => p.postMessage({ type: "ping" }), 15000);
    let model = "";
    p.onMessage.addListener(m => {
      if (p !== port) return;
      if (m.type === "model") { model = m.name; say(T("writes", { model })); }
      if (m.type === "thinking") say(T("thinks", { model }));
      if (m.type === "text") {
        state.answer = m.text;
        say(T("writes", { model }));
      }
      if (m.type === "done") {
        cancelPort();
        state.answer = m.text;
        state.signature = m.signature ?? "";
        if (state.askField) {
          state.askField = false;
          state.target = null;
          state.phase = "await";
          refresh();
          say(T("oldStays"));
          return;
        }
        if (!state.target?.isConnected) state.target = focusedField() ?? recentField() ?? onlyField();
        if (state.target) insertAnswer();
        else { state.phase = "await"; refresh(); }
      }
      if (m.type === "error") { cancelPort(); fail(m.message, m.action); }
    });
    p.onDisconnect.addListener(() => {
      if (p === port) { cancelPort(); fail(T("lost")); }
    });
    p.postMessage({ type: "generate", request });
  }

  function fail(message, action = null) {
    state.phase = "error";
    state.errorAction = action;
    refresh();
    say(message);
  }

  /* ---------- Einfügen ---------- */

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const contentOf = el => el.isContentEditable ? el.innerText : el.value;

  function setValue(el, value, caret) {
    // Setter des Prototyps benutzen, damit React & Co. die Änderung bemerken.
    const proto = el.localName === "textarea" ? el.ownerDocument.defaultView.HTMLTextAreaElement : el.ownerDocument.defaultView.HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
    el.setSelectionRange(caret, caret);
    el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText" }));
  }

  async function insertAnswer() {
    const el = state.target;
    state.phase = "inserting";
    let ok = false;
    try { ok = el.isContentEditable ? await insertRich(el, fullAnswer()) : insertPlain(el, fullAnswer()); }
    catch (e) { console.warn("{{name}}:", e); }
    if (ok) {
      state.phase = "done";
      state.doneAt = Date.now();
      state.spent = true;
      refresh();
    } else {
      state.target = null;
      state.phase = "await";
      refresh();
      say(T("refuses"));
    }
  }

  function insertPlain(el, text) {
    if (el.localName === "input") text = text.replace(/\s*\n+\s*/g, " ");
    const before = el.value;
    const start = el.selectionStart ?? before.length;
    const end = el.selectionEnd ?? before.length;
    const replaced = before.slice(start, end);
    el.focus();
    let done = false;
    try { done = el.ownerDocument.execCommand("insertText", false, text); } catch { /* unten */ }
    if (!done || el.value === before) setValue(el, before.slice(0, start) + text + before.slice(end), start + text.length);
    // Felder mit Zeichenlimit können den Text kürzen.
    const inserted = el.value.slice(start, el.value.length - (before.length - end));
    state.undo = () => {
      if (el.value.slice(start, start + inserted.length) !== inserted) return false;
      setValue(el, el.value.slice(0, start) + replaced + el.value.slice(start + inserted.length), start + replaced.length);
      return true;
    };
    return el.value !== before;
  }

  async function insertRich(el, text) {
    const doc = el.ownerDocument;
    const before = contentOf(el);
    el.focus();
    const sel = el.getRootNode().getSelection?.() ?? doc.getSelection();
    if (state.targetRange && el.contains(state.targetRange.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(state.targetRange);
    } else if (!sel.rangeCount || !el.contains(sel.anchorNode)) {
      sel.selectAllChildren(el);
      sel.collapseToEnd();
    }
    await wait(30); // Editoren übernehmen die Cursorposition verzögert

    // Editoren wie Lexical, ProseMirror, Slate oder Draft verarbeiten Einfügen selbst am saubersten.
    const data = new DataTransfer();
    data.setData("text/plain", text);
    const paste = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true, composed: true });
    const handled = !el.dispatchEvent(paste);
    if (handled) await wait(200);
    if (contentOf(el) === before) doc.execCommand("insertText", false, text);
    await wait(30);
    const after = contentOf(el);
    state.undo = async () => {
      const restored = () => contentOf(el).trim() === before.trim();
      if (contentOf(el) !== after) return false;
      el.focus();
      for (let i = 0; i < 40 && !restored(); i++) {
        const now = contentOf(el);
        if (!doc.execCommand("undo") || contentOf(el) === now) break;
      }
      await wait(50);
      if (contentOf(el) === after) {
        // Editoren mit eigenem Verlauf reagieren auf das Tastenkürzel.
        const mac = /mac/i.test(navigator.platform);
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "z", code: "KeyZ", keyCode: 90, ctrlKey: !mac, metaKey: mac, bubbles: true, cancelable: true, composed: true }));
        await wait(100);
      }
      if (contentOf(el) === after && !before.trim()) {
        // Das Feld war vorher leer: Inhalt auswählen und löschen.
        const s = el.getRootNode().getSelection?.() ?? doc.getSelection();
        s.selectAllChildren(el);
        await wait(50);
        doc.execCommand("delete");
        await wait(100);
      }
      return restored();
    };
    return after !== before;
  }

  async function undoInsert({ silent = false } = {}) {
    const undone = state.undo ? await state.undo() : false;
    state.undo = null;
    if (undone) {
      saveRange();
      if (!silent) { state.phase = "await"; state.target = null; refresh(); say(T("undone")); }
    } else if (silent) {
      state.askField = true; // alte Antwort steht noch da: nicht doppelt einfügen, sondern nachfragen
    } else {
      say(T("undoSelf"));
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullAnswer());
    } catch {
      const t = h("textarea", { value: fullAnswer() });
      root.append(t); t.select(); document.execCommand("copy"); t.remove();
    }
    say(T("copied"));
  }

  /* ---------- Befehle aus Rechtsklick, Menü und Tastenkürzel ---------- */

  function markedText() {
    const item = selectionItem();
    return item && !editableOf(item.range.commonAncestorContainer) ? item : null;
  }

  api.runtime.onMessage.addListener((msg, sender, respond) => {
    if (msg.type === "pageText") {
      const field = editableOf(globalThis.__fairresponseField) ?? focusedField();
      respond(selectionItem()?.text ?? (field && markedIn(field)?.text) ?? "");
    }
    if (msg.type === "release" && state.open) close();
    if (msg.type === "export") respond(exported());
    if (msg.type === "import") { imported(msg.data).then(() => respond(true)); return true; }
    if (["pick", "reply", "toggle"].includes(msg.type)) run(msg);
  });

  /* Die Auswahl gilt überall: Sie zieht in den Tab um, in dem du weitermachst. */
  function exported() {
    if (!state.open || state.phase === "done") return null;
    if (state.phase === "working" || state.phase === "inserting") return { busy: true };
    if (!state.items.length && !state.answer) return null;
    return { items: state.items.map(({ key, text }) => ({ key, text })), phase: state.phase === "await" ? "await" : "collect", answer: state.answer, signature: state.signature, request: state.request, note: state.note, model: state.model };
  }
  async function imported({ items, ...rest }) {
    await loadStrings();
    Object.assign(state, rest, { items: [], spent: false, undo: null, target: null, targetRange: null });
    open();
    state.items = items.map(i => stash.get(i.key) ?? { ...i, id: nextId++ });
    const field = focusedField();
    if (field) setTarget(field);
    refresh();
  }

  api.runtime.onConnect.addListener(p => {
    if (p.name !== "menu") return;
    menu = p;
    p.onDisconnect.addListener(() => { if (menu === p) { menu = null; show(); } });
    p.onMessage.addListener(async m => {
      if ("note" in m) state.note = m.note;
      if ("model" in m) state.model = m.model;
      if (m.standard) defaultModel = m.standard;
      if (m.do === "start") {
        await loadStrings();
        const fresh = !state.open || state.spent || state.phase === "await";
        open();
        fresh ? newCollection() : setPicking(true);
      }
      if (m.do === "marked") {
        const item = markedText();
        if (!item) return show();
        await loadStrings();
        open();
        addItem(item);
        refresh();
      }
      if (m.do === "reply") reply(m.mode);
      if (m.do === "remove") removeItem(m.id);
      if (m.do === "pause") setPicking(false);
      if (m.do === "bigger") bigger();
      if (m.do === "cancel") cancel();
      if (m.do === "undo") undoInsert();
      if (m.do === "end") close();
    });
    show();
  });

  async function run(msg) {
    const field = focusedField();
    if (state.phase === "working" || state.phase === "inserting") return;
    // Schnellantwort: markierter Text plus Tastenkürzel beantwortet sofort.
    const quick = msg.type === "toggle" && msg.quick && !field && selectionItem();
    if (msg.type === "toggle" && state.open && state.phase !== "done" && !quick) { close(); return; }
    if (quick) msg = { type: "reply", editable: false, selectionText: quick.text };
    await loadStrings();
    open();
    if (state.spent && !(msg.type === "reply" && !msg.editable)) newCollection();
    if (field) setTarget(field);

    if (msg.type === "reply" && !msg.editable) {
      const item = selectionItem() ?? { text: msg.selectionText.trim() };
      addItem(item);
      clearSelection();
      reply("new");
      return;
    }
    if (field && !state.items.length) {
      // Rechtsklick in ein Antwortfeld mit Zitat: markierte Stelle sofort beantworten, sonst das Zitat vormerken.
      const part = markedIn(field);
      if (msg.type === "reply" && part && /\s/.test(part.text)) {
        addItem(part);
        caretToTop(field);
        reply("new");
        return;
      }
      const quote = quoteIn(field);
      if (quote) {
        addItem({ text: quote.text, ...(quote.el && { el: quote.el }) });
        if (caretInQuote(field, quote)) caretToTop(field);
      }
    } else if (msg.type === "reply" && state.items.length) { reply("new"); return; }
    // Schon markierten Text direkt übernehmen, dann weiter auswählen lassen.
    const item = msg.editable ? null : markedText();
    if (item) { addItem(item); clearSelection(); }
    setPicking(true);
  }
})();
