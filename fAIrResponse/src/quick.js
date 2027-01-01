// 1-Klick-Schnellantwort: zeigt neben markiertem Text einen Roboter-Knopf.
// Läuft nur, wenn du die Funktion eingeschaltet und den Zugriff erlaubt hast.
// Der markierte Text verlässt dieses Skript erst beim Klick auf den Knopf.
(() => {
  if (globalThis.__fairresponseQuick) return;
  globalThis.__fairresponseQuick = true;
  const api = globalThis.browser ?? globalThis.chrome;

  const host = document.createElement("fairresponse-quick");
  host.style.cssText = "all:initial;position:fixed;z-index:2147483646;left:0;top:0";
  const root = host.attachShadow({ mode: "closed" });
  const NS = "http://www.w3.org/2000/svg";
  const shape = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  };
  const button = document.createElement("button");
  button.style.cssText = "all:initial;display:block;width:36px;height:36px;border-radius:8.2px;cursor:pointer;box-shadow:0 2px 10px rgba(45,20,25,.35)";
  // Dasselbe Logo wie icons/*.png, als Vektor, damit es in jeder Größe scharf bleibt.
  const RED = "#b70017";
  const svg = shape("svg", { viewBox: "0 0 1024 1024", width: 36, height: 36, "aria-hidden": "true" }, button);
  shape("rect", { width: 1024, height: 1024, rx: 232, fill: RED }, svg);
  shape("rect", { x: 322, y: 178, width: 380, height: 273, rx: 136.5, fill: "#fff" }, svg);
  shape("rect", { x: 402, y: 261, width: 53, height: 106, rx: 26.5, fill: RED }, svg);
  shape("rect", { x: 569, y: 261, width: 53, height: 106, rx: 26.5, fill: RED }, svg);
  shape("path", { d: "M421 489h182a198 198 0 0 1 198 198a159 159 0 0 1-159 159H261a38 38 0 0 1-38-38V687a198 198 0 0 1 198-198z", fill: "#fff" }, svg);
  shape("circle", { cx: 512, cy: 616, r: 57, fill: RED }, svg);
  shape("path", { d: "M484 660h56l18 89a18 18 0 0 1-18 21h-56a18 18 0 0 1-18-21z", fill: RED }, svg);
  root.append(button);

  const TOUCH = matchMedia("(pointer: coarse)").matches;
  if (TOUCH) { button.style.width = button.style.height = "46px"; button.style.borderRadius = "10.4px"; svg.setAttribute("width", 46); svg.setAttribute("height", 46); }
  let picked = "";       // Text beim Anzeigen, denn ein Fingertipp hebt die Markierung oft auf
  let pressing = false;

  const hide = () => { if (!pressing) host.remove(); };
  const isField = el => el?.matches?.("textarea,input") || el?.isContentEditable;

  addEventListener("focusin", e => {
    const el = e.composedPath()[0];
    if (isField(el)) globalThis.__fairresponseField = el;
  }, true);

  async function show() {
    const sel = getSelection();
    const text = sel?.toString().trim() ?? "";
    if (text.length < 3 || !sel.rangeCount || isField(document.activeElement)) return hide();
    // Während der Mehrfachauswahl stört der Knopf nur.
    if (document.querySelector("fairresponse-ui")) return hide();
    const node = sel.getRangeAt(0).commonAncestorContainer;
    if (isField(node.nodeType === 1 ? node : node.parentElement)) return hide();
    const rects = sel.getRangeAt(0).getClientRects();
    const r = rects[rects.length - 1];
    if (!r) return hide();
    if (!button.title) {
      button.title = await api.runtime.sendMessage({ type: "quickLabel" });
      button.setAttribute("aria-label", button.title);
    }
    picked = text;
    // Auf Touch-Geräten Platz für die Anfasser der Markierung lassen.
    const size = TOUCH ? 52 : 42;
    host.style.left = `${Math.max(4, Math.min(innerWidth - size, r.right + 6))}px`;
    host.style.top = `${Math.max(4, Math.min(innerHeight - size, r.bottom + (TOUCH ? 30 : 4)))}px`;
    document.documentElement.append(host);
  }

  addEventListener("pointerup", e => { if (!e.composedPath().includes(host)) setTimeout(show, 10); }, true);
  addEventListener("pointerdown", e => { if (!e.composedPath().includes(host)) hide(); }, true);
  addEventListener("scroll", hide, { capture: true, passive: true });
  addEventListener("keydown", hide, true);

  if (TOUCH) {
    // Langes Drücken löst kein pointerup aus, deshalb auf die Markierung selbst achten.
    let timer = 0;
    const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (!pressing) show(); }, 350); };
    document.addEventListener("selectionchange", later);
    addEventListener("scroll", later, { capture: true, passive: true });
  }

  button.addEventListener("pointerdown", e => { e.preventDefault(); pressing = true; setTimeout(() => { pressing = false; }, 900); }); // Markierung behalten
  button.addEventListener("click", e => {
    if (!e.isTrusted) return;
    e.stopPropagation();
    api.runtime.sendMessage({ type: "quick", selectionText: getSelection().toString().trim() || picked });
    pressing = false;
    hide();
  });
})();
