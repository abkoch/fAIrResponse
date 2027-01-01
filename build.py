"""Baut dist/<browser>/ und je ein ZIP. Aufruf: python3 build.py
Name, Firefox-Kennung, Autor und Sponsorenlink stehen in config.json."""
import base64, html as H, json, re, shutil, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).parent
DIST = ROOT / "dist"
VERSION = "1.0.2"  # vor jeder Veröffentlichung erhöhen

# ---------- Angaben aus config.json prüfen und als Platzhalter {{…}} bereitstellen ----------
def stop(text):
    sys.exit(f"Fehler in config.json: {text}")

try:
    config = json.loads((ROOT / "config.json").read_text("utf-8"))
    NAME, FIREFOX_ID = config["name"].strip(), config["firefoxKennung"].strip()
    author = {k: config["autor"].get(k, "").strip() for k in ("name", "anschrift", "email")}
    donate = config.get("sponsorenlink", "").strip()
    source = config.get("quellcode", "").strip().rstrip("/")
    chrome_store, firefox_store = (config.get(k, "").strip() for k in ("chromeStore", "firefoxStore"))
except json.JSONDecodeError as e:
    stop(f"Zeile {e.lineno} ist kein gültiges JSON (Komma oder Anführungszeichen?).")
except (KeyError, AttributeError) as e:
    stop(f"Angabe fehlt oder ist kein Text ({e}).")
if not 1 <= len(NAME) <= 45 or re.search(r"""["'`\\<>&{}$\n]""", NAME):
    stop("name braucht 1 bis 45 Zeichen, ohne Anführungszeichen und ohne \\ < > & { } $.")
if not re.fullmatch(r"[A-Za-z0-9._-]*@[A-Za-z0-9._-]+", FIREFOX_ID) or len(FIREFOX_ID) > 80:
    stop("firefoxKennung muss wie name@domain.de aussehen, höchstens 80 Zeichen.")
if not author["name"] and not author["email"]:
    stop("autor braucht mindestens name oder email.")
if re.search(r"\*/|--|[{}\n]", author["name"]):
    stop("autor.name darf keine Zeilenumbrüche, geschweiften Klammern, -- oder */ enthalten.")
if author["email"] and not re.fullmatch(r"[^\s@<>\"']+@[^\s@<>\"']+", author["email"]):
    stop("autor.email ist keine E-Mail-Adresse.")
for key, url in (("sponsorenlink", donate), ("quellcode", source), ("chromeStore", chrome_store), ("firefoxStore", firefox_store)):
    if url and not re.fullmatch(r"https://[^\s\"'<>\\{}]+", url):
        stop(f"{key} muss mit https:// beginnen oder leer sein.")

# ---------- data/lists.json prüfen: Sie ist für alle Versionen ab 1.0.2 sofort nach dem Push gültig ----------
def bad(text):
    sys.exit(f"Fehler in data/lists.json: {text}")

try:
    lists = json.loads((ROOT / "data/lists.json").read_text("utf-8"))
except json.JSONDecodeError as e:
    bad(f"Zeile {e.lineno} ist kein gültiges JSON (Komma oder Anführungszeichen?).")
HOST = re.compile(r"([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}")
is_url = lambda v: isinstance(v, str) and bool(re.fullmatch(r"https://[^\s\"'<>\\]+", v))
if not isinstance(lists, dict) or lists.get("format") != 1:
    bad('"format" muss 1 bleiben.')
if not re.fullmatch(r"\d{4}-\d\d-\d\d", str(lists.get("updated"))):
    bad('"updated" braucht ein Datum wie 2027-01-31.')
if not isinstance(lists.get("lists"), list) or not lists["lists"] or not all(map(is_url, lists["lists"])):
    bad('"lists" braucht mindestens eine Adresse, alle mit https://.')
for host, rule in lists.get("providerRules", {}).items():
    if not HOST.fullmatch(host):
        bad(f'"providerRules": {host} ist kein Servername (ohne https:// und ohne Pfad).')
    for key, kind in {"default": bool, "training": bool, "retention": bool, "name": str}.items():
        if key in rule and not isinstance(rule[key], kind):
            bad(f'{host}: "{key}" hat den falschen Typ.')
    for key in ("about", "terms"):
        if key in rule and not is_url(rule[key]):
            bad(f'{host}: "{key}" muss mit https:// beginnen.')
    if rule.get("default") and not (rule.get("name") and rule.get("terms")):
        bad(f'{host}: Wer "default" ist, braucht auch "name" und "terms".')
for b in lists.get("blocked", []):
    match = b if isinstance(b, str) else b.get("match") if isinstance(b, dict) else None
    if not isinstance(match, str) or not (HOST.fullmatch(match) or is_url(match)):
        bad(f'"blocked": {b} ist weder Servername noch https-Adresse.')
DEFAULT_HOSTS = [h for h, r in lists.get("providerRules", {}).items() if r.get("default")]
github = re.fullmatch(r"https://github\.com/([\w.-]+/[\w.-]+)", source)
LISTS_URL = f"https://raw.githubusercontent.com/{github[1]}/main/data/lists.json" if github else ""

SLUG = re.sub(r"[^a-z0-9]+", "-", NAME.lower()).strip("-") or "erweiterung"
VALUES = {
    "name": NAME, "listsUrl": LISTS_URL, "listsJson": json.dumps(lists, ensure_ascii=False), "slug": SLUG, "firefoxId": FIREFOX_ID, "donate": donate, "source": source,
    "nameHtml": NAME.replace("AI", "<span>AI</span>", 1),
    "holder": author["name"] or author["email"],
    "holderHtml": H.escape(author["name"] or author["email"]),
    "authorHtml": "<br>".join(
        f'<a href="mailto:{H.escape(v)}">{H.escape(v)}</a>' if k == "email" else H.escape(v).replace("\n", "<br>")
        for k, v in author.items() if v),
    "sourceNotice": f"\nSource code: {source}" if source else "",
    "sourceDe": f'\n    <p>Quellcode und Fehlermeldungen: <a href="{H.escape(source)}">{H.escape(source)}</a>. Meldungen dort sind öffentlich. Trage keine persönlichen Daten und keine API-Schlüssel ein.</p>' if source else "",
    "sourceEn": f'\n    <p>Source code and bug reports: <a href="{H.escape(source)}">{H.escape(source)}</a>. Reports there are public. Do not include personal data or API keys.</p>' if source else "",
    # Store-Links: Solange ein Feld leer ist, steht dort nur der Weg über das Paket.
    "chromeEn": f"**[Install from the Chrome Web Store]({chrome_store})**<br>Or by hand: unzip" if chrome_store else "Unzip",
    "chromeDe": f"**[Im Chrome Web Store installieren]({chrome_store})**<br>Oder von Hand: " if chrome_store else "",
    "firefoxEn": f"**[Install from Firefox Add-ons]({firefox_store})**<br>Or for a quick test" if firefox_store else "To try it out",
    "firefoxDe": f"**[Bei Firefox Add-ons installieren]({firefox_store})**<br>Oder kurz ausprobieren" if firefox_store else "Zum Ausprobieren",
    "firefoxSignedEn": "" if firefox_store else " Permanent installation requires a version signed by Mozilla.",
    "firefoxSignedDe": "" if firefox_store else " Dauerhaft geht es nur mit einer von Mozilla signierten Fassung.",
    "chromeGuide": f"Am einfachsten im [Chrome Web Store]({chrome_store}) auf **Hinzufügen** klicken. Updates kommen dann von selbst.\n\nOder von Hand:\n" if chrome_store else "",
    "firefoxGuide": f"- **Am einfachsten:** bei [Firefox Add-ons]({firefox_store}) installieren. Updates kommen dann von selbst.\n" if firefox_store else "",
    "contactMd": "<br>".join(H.escape(v).replace("\n", "<br>") for v in author.values() if v),
    "sponsorEn": f"\n\n[Support the project]({donate}) (voluntary, all features stay free)" if donate else "",
    "sponsorDe": f"\n\n[Projekt unterstützen]({donate}) (freiwillig, alle Funktionen bleiben kostenlos)" if donate else "",
}

def fill(text):
    return re.sub(r"\{\{(\w+)\}\}", lambda m: VALUES[m[1]], text)

base = {
    "manifest_version": 3,
    "name": NAME,
    "version": VERSION,
    "description": "__MSG_description__",
    "default_locale": "en",
    "icons": {str(n): f"icons/{n}.png" for n in (16, 32, 48, 128)},
    "action": {"default_title": NAME, "default_popup": "popup.html",
               "default_icon": {"16": "icons/16.png", "32": "icons/32.png"}},
    "options_ui": {"page": "options.html", "open_in_tab": True},
    "permissions": ["activeTab", "contextMenus", "scripting", "storage"],
    # Listen, die Anbieter mit "default" in data/lists.json und OpenRouter. Alle anderen Adressen gibt der Nutzer beim Einrichten frei.
    "host_permissions": ["https://raw.githubusercontent.com/*", *[f"https://{h}/*" for h in DEFAULT_HOSTS], "https://openrouter.ai/*"],
    "optional_host_permissions": ["https://*/*", "http://*/*"],
    "commands": {"_execute_action": {"suggested_key": {"default": "Alt+Shift+C"}},
                 "pick": {"suggested_key": {"default": "Alt+Shift+A"}, "description": "__MSG_pick__"}},
}
event_page = {"scripts": ["background.js"], "type": "module"}

manifests = {
    "chrome": {**base, "minimum_chrome_version": "116",
               "background": {"service_worker": "background.js", "type": "module"}},
    "firefox": {**base, "background": event_page,
                "browser_specific_settings": {"gecko": {
                    "id": FIREFOX_ID, "strict_min_version": "140.0",
                    "data_collection_permissions": {"required": ["websiteContent", "personalCommunications"]}},
                    "gecko_android": {"strict_min_version": "142.0"}}},
    "safari": {**base, "background": event_page,
               "browser_specific_settings": {"safari": {"strict_min_version": "17.4"}}},
}

# Diese Dateien im Hauptordner werden erzeugt, geändert wird in vorlagen/.
for f in ("README.md", "README.de.md", "ANLEITUNG.md", "LICENSE", "NOTICE"):
    (ROOT / f).write_text(fill((ROOT / "vorlagen" / f).read_text("utf-8")), "utf-8")

shutil.rmtree(DIST, ignore_errors=True)
for name, manifest in manifests.items():
    out = DIST / name
    shutil.copytree(ROOT / "src", out)
    for f in out.rglob("*"):
        if f.suffix in (".js", ".html", ".css", ".json"):
            f.write_text(fill(f.read_text("utf-8")), "utf-8")
    # Urheberhinweis in jede Datei und zusammen mit der Lizenz ins Paket.
    note = f"{NAME} | Copyright (c) 2026 {VALUES['holder']} | Licensed under the EUPL 1.2, see LICENSE.txt"
    for f in out.iterdir():
        if f.suffix in (".js", ".css"):
            f.write_text(f"/*! {note} */\n" + f.read_text("utf-8"), "utf-8")
        elif f.suffix == ".html":
            f.write_text(f.read_text("utf-8").replace("<html", f"<!-- {note} -->\n<html", 1), "utf-8")
    (out / "LICENSE.txt").write_text((ROOT / "NOTICE").read_text("utf-8") + "\n" + "-" * 72 + "\n\n" + (ROOT / "LICENSE").read_text("utf-8"), "utf-8")
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), "utf-8")
    with zipfile.ZipFile(DIST / f"{SLUG}-{name}.zip", "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(out.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(out))
# Einzelne Datei der Rechtstexte zum Veröffentlichen (die Stores verlangen eine Adresse dafür)
html = fill((ROOT / "src/legal.html").read_text("utf-8")).replace('<a href="license.html">', '<a href="https://eupl.eu/1.2/de/">', 1).replace('<a href="license.html">', '<a href="https://eupl.eu/1.2/en/">')
html = re.sub(r"<!--nav-->.*?<!--/nav-->", "", html).replace('<div class="sub">', "<div>")
icon = "data:image/png;base64," + base64.b64encode((ROOT / "src/icons/128.png").read_bytes()).decode()
html = re.sub(r'<link rel="stylesheet"[^>]*>', lambda _: "<style>" + (ROOT / "src/options.css").read_text("utf-8") + "</style>", html)
html = re.sub(r'<script.*?</script>', "", html).replace("icons/48.png", icon).replace("icons/128.png", icon)
html = html.replace("</body>", """<script>
const show = l => { document.documentElement.lang = l; document.querySelectorAll("article").forEach(a => a.hidden = a.lang !== l); };
document.querySelectorAll("[data-lang]").forEach(b => b.onclick = () => show(b.dataset.lang));
show(navigator.language.startsWith("de") ? "de" : "en");
</script>
</body>""")
(DIST / "Datenschutz-und-Hinweise.html").write_text(html, "utf-8")
(ROOT / "docs").mkdir(exist_ok=True)
(ROOT / "docs/index.html").write_text(html, "utf-8")  # für GitHub Pages
print("fertig:", *sorted(p.name for p in DIST.glob("*.zip")))
