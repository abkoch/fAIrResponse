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
    signature: ""
  };
  let strings = {};
  const T = (key, params = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g, (all, k) => params[k] ?? all);
  const fullAnswer = () => state.answer + (state.answer && state.signature ? `\n\n${state.signature}` : "");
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
    .panel{position:fixed;right:16px;bottom:16px;width:340px;max-width:calc(100vw - 32px);max-height:min(560px,calc(100vh - 32px));display:flex;flex-direction:column;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 34px rgba(10,18,28,.25);pointer-events:auto;overflow:hidden}
    .panel.left{right:auto;left:16px}
    header{display:flex;align-items:center;gap:2px;padding:10px 8px 6px 14px}
    header b{flex:1;font-weight:650;font-size:15px}
    .body{padding:0 14px 14px;overflow:auto;display:flex;flex-direction:column;gap:10px}
    button{cursor:pointer;color:inherit}
    button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--ring);outline-offset:1px}
    .icon{width:32px;height:32px;border:0;border-radius:8px;background:none;font-size:16px;color:var(--soft)}
    .icon:hover{background:var(--field);color:var(--ink)}
    .hint{color:var(--soft)}
    .error{color:var(--bad)}
    ol{list-style:none;padding:0;display:flex;flex-direction:column;gap:4px;max-height:150px;overflow:auto}
    li{display:flex;align-items:center;gap:8px;background:var(--field);border-radius:8px;padding:2px 2px 2px 8px}
    li i{flex:none;min-width:20px;height:20px;border-radius:10px;background:var(--mark);color:var(--on-mark);font-style:normal;font-weight:650;font-size:12px;line-height:20px;text-align:center}
    li span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    input,select{width:100%;height:36px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink)}
    .row{display:flex;gap:8px;flex-wrap:wrap}
    .btn{height:36px;padding:0 12px;border:1px solid var(--line);border-radius:8px;background:var(--paper);white-space:nowrap}
    .btn:hover{background:var(--field)}
    .main,.main:hover{flex:1;border-color:var(--main);background:var(--main);color:var(--on-main);font-weight:600}
    .main:hover{filter:brightness(1.1)}
    .btn:disabled{opacity:.45;cursor:default}
    .answer{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--field);border-radius:8px;padding:10px;max-height:180px;overflow:auto}
    @media (pointer:coarse){
      input,select{height:44px;font-size:16px}
      .btn{height:44px;padding:0 14px;font-size:15px}
      .icon{width:44px;height:44px;font-size:18px}
      .badge{height:32px;padding:0 11px;border-radius:16px;font-size:15px}
    }
    /* Smartphone: Leiste am unteren (oder per Knopf oberen) Rand statt schwebendem Fenster */
    .panel.sheet{left:0;right:auto;bottom:0;max-width:none;border-width:1px 0 0;border-radius:16px 16px 0 0;padding-bottom:env(safe-area-inset-bottom)}
    .panel.sheet.left{bottom:auto;top:0;border-width:0 0 1px;border-radius:0 0 16px 16px;padding:env(safe-area-inset-top) 0 0}
    .sheet.compact input,.sheet.compact select{display:none}
    .sheet .row .btn{flex:1 1 auto}
    .sheet ol{max-height:100px}
    .sheet .answer{max-height:24vh}
    @media (max-height:480px){.panel{max-height:calc(100vh - 12px);bottom:6px}.answer{max-height:90px}ol{max-height:70px}}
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

  const marks = h("div");
  const hover = h("div", { class: "box hover", hidden: true });
  const heading = h("b");
  const pickButton = h("button", { class: "btn", onclick: () => setPicking(!state.picking) });
  const hint = h("p", { class: "hint", role: "status" });
  const list = h("ol");
  const answer = h("div", { class: "answer" });
  const note = h("input", {
    onkeydown: e => { if (e.key === "Enter" && !e.isComposing) reply(state.phase === "done" ? "again" : "new"); }
  });
  const modelSelect = h("select", { onchange: () => { state.model = modelSelect.value; } });
  const actions = h("div", { class: "row" });
  const sideButton = h("button", { class: "icon", onclick: () => { panel.classList.toggle("left"); fit(); } }, "⇄");
  const settingsButton = h("button", { class: "icon", onclick: () => api.runtime.sendMessage({ type: "options" }) }, "⚙");
  const closeButton = h("button", { class: "icon", onclick: close }, "✕");
  const panel = h("section", { class: "panel", role: "dialog", "aria-label": "{{name}}" },
    h("header", {}, heading, sideButton, settingsButton, closeButton),
    h("div", { class: "body" }, hint, list, answer, note, modelSelect, actions));
  root.append(marks, hover, panel);

  // Auf Touch-Geräten am sichtbaren Ausschnitt ausrichten: So bleibt die Leiste auch bei offener
  // Bildschirmtastatur, beim Zoomen und auf Seiten ohne Mobilansicht ganz und lesbar zu sehen.
  function fit() {
    const v = window.visualViewport;
    const style = panel.style;
    const wide = v ? v.width * v.scale : innerWidth;
    panel.classList.toggle("sheet", wide <= 600);
    if (!v || !(TOUCH || wide <= 600)) { style.transform = style.width = style.maxHeight = ""; return; }
    const sheet = wide <= 600;
    const left = panel.classList.contains("left");
    const box = host.getBoundingClientRect(); // Bezugsfläche von position:fixed
    const atTop = sheet && left;
    const atRight = !sheet && !left;
    const x = atRight ? v.offsetLeft + v.width - box.width : v.offsetLeft;
    const y = atTop ? v.offsetTop : v.offsetTop + v.height - box.height;
    style.transformOrigin = `${atRight ? "100%" : "0"} ${atTop ? "0" : "100%"}`;
    style.transform = `translate(${x}px,${y}px) scale(${1 / v.scale})`;
    style.width = sheet ? `${wide}px` : "";
    const high = v.height * v.scale;
    style.maxHeight = `${Math.round(high < 420 ? high - 12 : high * 0.66)}px`;
  }
  window.visualViewport?.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("scroll", fit);
  addEventListener("resize", fit, { passive: true });

  function applyStrings() {
    for (const [el, key] of [[sideButton, "side"], [settingsButton, "settings"], [closeButton, "close"]]) {
      el.title = T(key);
      el.setAttribute("aria-label", T(key));
    }
    note.placeholder = T("wish");
    note.setAttribute("aria-label", T("wish"));
    modelSelect.setAttribute("aria-label", T("model"));
  }

  // Tastendrücke im Panel sollen keine Kürzel der Webseite auslösen.
  for (const type of ["keydown", "keyup", "keypress"]) {
    host.addEventListener(type, e => { if (e.key !== "Escape") e.stopPropagation(); });
  }

  const button = (label, onclick, cls = "btn", disabled = false) => h("button", { class: cls, onclick, disabled }, label);

  function render() {
    const { phase, items, target } = state;
    const n = items.length;
    const field = target ? fieldName(target) : null;

    heading.textContent = {
      collect: n === 0 ? T("what") : n === 1 ? T("one") : T("many", { n }),
      working: T("working"),
      await: T("ready"),
      done: T("inserted"),
      error: T("failed")
    }[phase];

    hint.className = phase === "error" ? "error" : "hint";
    if (phase === "collect") {
      hint.textContent = state.picking
        ? (n === 0
            ? T(TOUCH ? "hintPickTouch" : "hintPick")
            : field ? T("hintInto", { field }) : T("hintField"))
        : T("hintPaused");
    }
    if (phase === "await") hint.textContent = T("hintClick");
    if (phase === "done") hint.textContent = state.signature ? T("hintCheck") : `${T("hintCheck")} ${T("hintDisclose")}`;

    list.hidden = n === 0 || phase === "done" || phase === "await";
    list.replaceChildren(...items.map((item, i) => h("li", {},
      h("i", {}, String(i + 1)),
      h("span", { title: item.text.slice(0, 400) }, item.text.replace(/\s+/g, " ").slice(0, 120)),
      h("button", { class: "icon", "aria-label": T("deselect", { n: i + 1 }), disabled: phase === "working", onclick: () => removeItem(item.id) }, "✕"))));

    answer.hidden = !state.answer || phase === "collect" || phase === "error";
    answer.textContent = fullAnswer();
    note.hidden = phase === "working" || phase === "await";
    modelSelect.hidden = phase === "working" || phase === "await";

    panel.classList.toggle("compact", phase === "collect" && n === 0);
    const last = items.at(-1);
    const wider = TOUCH && state.picking && last?.el && parentOf(last.el);

    pickButton.textContent = state.picking ? T("pause") : T("resume");
    const row = {
      collect: () => [
        ...(state.touchSel ? [button(T("useSel"), () => { addItem(state.touchSel); state.touchSel = null; getSelection()?.removeAllRanges(); refresh(); }, "btn main")] : []),
        button(T("answer"), () => reply("new"), state.touchSel ? "btn" : "btn main", n === 0), pickButton,
        ...(wider && wider !== document.body && wider !== document.documentElement ? [button(T("bigger"), () => {
          state.items.pop();
          addItem({ text: textOf(wider), el: wider });
          refresh();
        })] : []),
        ...(n > 1 ? [button(T("clear"), () => { state.items = []; refresh(); })] : [])],
      working: () => [button(T("cancel"), cancel)],
      await: () => [button(T("copy"), copy, "btn main"), button(T("discard"), newCollection)],
      done: () => [button(T("again"), () => reply("again")), button(T("shorter"), () => reply("shorter")), button(T("undo"), undoInsert), button(T("copy"), copy)],
      error: () => [button(T("retry"), () => reply("new"), "btn main", n === 0),
        ...(state.errorAction === "options" ? [button(T("settings"), () => api.runtime.sendMessage({ type: "options" }))] : [])]
    }[phase]();
    actions.replaceChildren(...row);
  }

  function refresh() { render(); drawMarks(); }

  function open() {
    if (!host.isConnected) document.documentElement.append(host);
    state.open = true;
    fit();
  }

  function close() {
    cancelPort();
    Object.assign(state, { open: false, items: [], phase: "collect", answer: "", undo: null, target: null, targetRange: null, spent: false });
    note.value = "";
    setPicking(false);
    refresh();
    host.remove();
  }

  function newCollection() {
    Object.assign(state, { items: [], phase: "collect", answer: "", undo: null, spent: false });
    note.value = "";
    setPicking(true);
  }

  async function loadModels() {
    const m = await api.runtime.sendMessage({ type: "models" });
    strings = m.strings;
    applyStrings();
    modelSelect.replaceChildren(...m.options.map(o => h("option", { value: o.ref }, o.label)));
    modelSelect.value = m.current;
    state.model = m.current;
  }

  /* ---------- Markierungen über der Seite ---------- */

  function place(box, r, pad = 2) {
    box.style.left = `${r.left - pad}px`;
    box.style.top = `${r.top - pad}px`;
    box.style.width = `${r.width + pad * 2}px`;
    box.style.height = `${r.height + pad * 2}px`;
  }

  function rectsOf(item) {
    if (item.el) return item.el.isConnected ? [item.el.getBoundingClientRect()] : [];
    if (item.range) return [...item.range.getClientRects()].filter(r => r.width > 1 && r.height > 1).slice(0, 80);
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
    let el = node instanceof Element ? node : node?.parentElement;
    const stop = e => !e || e === document.body || e === document.documentElement;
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
    state.items.push(item);
    if (state.phase !== "working") state.phase = "collect";
  }

  function removeItem(id) {
    state.items = state.items.filter(i => i.id !== id);
    if (state.phase === "error") state.phase = "collect";
    refresh();
  }

  function selectionItem() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const text = sel.toString().trim();
    return text ? { text, range: sel.getRangeAt(0).cloneRange() } : null;
  }

  function setPicking(on) {
    state.picking = on;
    hover.hidden = true;
    // iOS meldet Tippen auf gewöhnlichen Text nur, wenn der Zeiger „pointer“ ist.
    document.documentElement.style.cursor = on ? (TOUCH ? "pointer" : "crosshair") : "";
    state.touchSel = null;
    if (on && ["done", "error", "await"].includes(state.phase)) state.phase = "collect";
    if (state.open) refresh();
  }

  const ours = e => e.composedPath().includes(host);
  const nodeOf = e => e.composedPath()[0];
  const active = e => state.open && state.picking && state.phase !== "working" && !ours(e);

  addEventListener("mousemove", e => {
    if (!active(e)) { hover.hidden = true; return; }
    const node = nodeOf(e);
    if (editableOf(node) || e.buttons) { hover.hidden = true; return; }
    const existing = rangeItemAtPoint(e.clientX, e.clientY) ?? itemAt(node);
    const el = existing ? null : blockAt(node, e.shiftKey);
    const rect = existing ? rectsOf(existing)[0] : el?.getBoundingClientRect();
    hover.hidden = !rect;
    hover.classList.toggle("off", Boolean(existing));
    if (rect) place(hover, rect);
  }, { capture: true, passive: true });

  // Umschalt+Klick würde sonst eine Textauswahl aufziehen.
  addEventListener("mousedown", e => {
    if (active(e) && e.button === 0 && e.shiftKey && !editableOf(nodeOf(e))) e.preventDefault();
  }, true);

  addEventListener("click", e => {
    if (!active(e) || e.button !== 0 || !e.isTrusted) return;
    const node = nodeOf(e);
    if (editableOf(node)) return; // Textfelder bleiben normal bedienbar und werden zum Ziel
    e.preventDefault();
    e.stopImmediatePropagation();

    const selected = e.shiftKey ? null : selectionItem();
    state.touchSel = null;
    if (selected) {
      addItem(selected);
      getSelection().removeAllRanges();
    } else {
      const existing = rangeItemAtPoint(e.clientX, e.clientY) ?? itemAt(node);
      if (existing) { removeItem(existing.id); hover.hidden = true; return; }
      const el = blockAt(node, e.shiftKey);
      if (el) addItem({ text: textOf(el), el });
    }
    hover.hidden = true;
    refresh();
  }, true);

  addEventListener("keydown", e => {
    if (e.key !== "Escape" || !state.open || state.phase === "working") return;
    if (state.picking) { e.stopPropagation(); setPicking(false); }
    else if (ours(e)) close();
  }, true);

  /* ---------- Textfeld finden ---------- */

  function editableOf(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el || el === host) return null;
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

  let focusTimer = 0;
  const checkField = () => {
    if (!state.open || state.phase === "done") return;
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      const f = focusedField();
      if (!f) return;
      if (f !== state.target) setTarget(f); else saveRange();
      if (state.phase === "await") insertAnswer();
      else if (state.phase === "collect") render();
    }, 120);
  };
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
      state.request = { items: state.items.map(i => i.text), title: document.title };
    } else {
      previous = state.answer;
      if (state.undo) await undoInsert({ silent: true });
    }
    const request = { ...state.request, note: note.value, model: state.model, mode, previous };

    cancelPort();
    setPicking(false);
    state.phase = "working";
    state.answer = "";
    hint.textContent = T("connecting");
    refresh();

    const p = port = api.runtime.connect({ name: "generate" });
    pingTimer = setInterval(() => p.postMessage({ type: "ping" }), 15000);
    let model = "";
    p.onMessage.addListener(m => {
      if (p !== port) return;
      if (m.type === "model") { model = m.name; hint.textContent = T("writes", { model }); }
      if (m.type === "thinking") hint.textContent = T("thinks", { model });
      if (m.type === "text") {
        hint.textContent = T("writes", { model });
        state.answer = m.text;
        answer.hidden = false;
        answer.textContent = m.text;
        answer.scrollTop = answer.scrollHeight;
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
          hint.textContent = T("oldStays");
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
    hint.textContent = message;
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
      state.spent = true;
      refresh();
    } else {
      state.target = null;
      state.phase = "await";
      refresh();
      hint.textContent = T("refuses");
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
      if (!silent) { state.phase = "await"; state.target = null; refresh(); hint.textContent = T("undone"); }
    } else if (silent) {
      state.askField = true; // alte Antwort steht noch da: nicht doppelt einfügen, sondern nachfragen
    } else {
      hint.textContent = T("undoSelf");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullAnswer());
    } catch {
      const t = h("textarea", { value: fullAnswer() });
      root.append(t); t.select(); document.execCommand("copy"); t.remove();
    }
    hint.textContent = T("copied");
  }

  /* ---------- Befehle aus Menü, Symbol und Tastenkürzel ---------- */

  api.runtime.onMessage.addListener(async msg => {
    if (!["pick", "reply", "toggle"].includes(msg.type)) return;
    const field = focusedField();
    if (state.phase === "working" || state.phase === "inserting") return;
    // Schnellantwort: markierter Text plus Klick aufs Symbol beantwortet sofort.
    const quick = msg.type === "toggle" && msg.quick && !field && selectionItem();
    if (msg.type === "toggle" && state.open && !quick) { close(); return; }
    if (quick) msg = { type: "reply", editable: false, selectionText: quick.text };
    if (!state.open || !state.model) await loadModels();
    open();
    if (field) setTarget(field);

    if (msg.type === "reply" && !msg.editable) {
      const item = selectionItem() ?? { text: msg.selectionText.trim() };
      addItem(item);
      getSelection()?.removeAllRanges();
      reply("new");
      return;
    }
    if (state.spent) newCollection();
    if (msg.type === "reply" && state.items.length) { reply("new"); return; }
    // Schon markierten Text direkt übernehmen, dann weiter auswählen lassen.
    const item = msg.editable ? null : selectionItem();
    if (item && !editableOf(item.range.commonAncestorContainer)) { addItem(item); getSelection().removeAllRanges(); }
    setPicking(true);
  });
})();
