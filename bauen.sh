#!/usr/bin/env bash
# Baut aus dem Quelltext die fertigen ZIP-Pakete für Chrome, Firefox und Safari.
#
#   ./bauen.sh                      aus diesem Ordner bauen
#   ./bauen.sh quellcode.zip        Quellcode-Paket hier einspielen, dann bauen
#   ./bauen.sh --pruefen            zusätzlich Mozillas Prüfprogramm ausführen (braucht Node.js)
#
# Ergebnis: dist/<name>-chrome.zip, dist/<name>-firefox.zip, dist/<name>-safari.zip
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

stop() { echo "Fehler: $*" >&2; exit 1; }
command -v python3 >/dev/null || stop "Python 3 fehlt."

pruefen=nein
paket=""
for arg in "$@"; do
  case "$arg" in
    --pruefen) pruefen=ja ;;
    -h|--help) sed -n '2,8p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) stop "Unbekannte Option $arg" ;;
    *) paket="$arg" ;;
  esac
done

if [[ -n "$paket" ]]; then
  [[ -f "$paket" ]] || stop "$paket gibt es nicht."
  # Nicht gesicherte eigene Änderungen gehen sonst verloren.
  if [[ -d .git && -n "$(git status --porcelain)" ]]; then
    stop "Es gibt noch nicht eingecheckte Änderungen. Zuerst git commit oder git stash ausführen."
  fi
  neu=$(mktemp -d)
  trap 'rm -rf "$neu"' EXIT
  python3 -m zipfile -e "$paket" "$neu"
  fund=$(find "$neu" -maxdepth 2 -name build.py | head -n 1)
  [[ -n "$fund" ]] || stop "$paket ist kein Quellcode-Paket (build.py fehlt)."
  quelle=$(dirname "$fund")
  [[ -f "$quelle/config.json" && -d "$quelle/src" && -d "$quelle/vorlagen" ]] || stop "$paket ist kein Quellcode-Paket (config.json, src oder vorlagen fehlen)."
  # Eigene Angaben behalten, nur neue Felder ergänzen.
  if [[ -f config.json ]]; then
    python3 - config.json "$quelle/config.json" <<'PY'
import json, sys
mine, new = (json.load(open(p, encoding="utf-8")) for p in sys.argv[1:])
def merge(a, b):
    return {k: merge(a[k], v) if isinstance(v, dict) and isinstance(a.get(k), dict) else a.get(k, v) for k, v in b.items()} | {k: v for k, v in a.items() if k not in b}
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write(json.dumps(merge(mine, new), indent=2, ensure_ascii=False) + "\n")
PY
  fi
  # Ist die eigene data/lists.json neuer oder gleich alt, bleibt sie.
  if [[ -f data/lists.json ]] && python3 -c 'import json, sys; a, b = (json.load(open(p, encoding="utf-8"))["updated"] for p in sys.argv[1:]); sys.exit(a < b)' data/lists.json "$quelle/data/lists.json" 2>/dev/null; then
    cp data/lists.json "$quelle/data/lists.json"
    echo "Deine data/lists.json bleibt erhalten."
  fi
  rm -rf src vorlagen   # damit entfallene Dateien nicht liegen bleiben
  rm -f bauen.sh        # dieses Skript läuft gerade und darf nicht überschrieben werden
  cp -R "$quelle/." .
  chmod +x bauen.sh     # das Entpacken vergisst das Recht zum Ausführen
  echo "Quelltext aus $(basename "$paket") eingespielt."
fi

python3 build.py

# Jedes Paket kontrollieren: lesbar, Manifest im Hauptverzeichnis, überall dieselbe Version.
python3 - <<'PY'
import glob, json, sys, zipfile
versions = set()
for browser in ("chrome", "firefox", "safari"):
    found = glob.glob(f"dist/*-{browser}.zip")
    if len(found) != 1:
        sys.exit(f"Fehler: Paket für {browser} fehlt.")
    with zipfile.ZipFile(found[0]) as z:
        if z.testzip():
            sys.exit(f"Fehler: {found[0]} ist beschädigt.")
        manifest = json.loads(z.read("manifest.json"))
        broken = [n for n in z.namelist() if n.endswith((".js", ".html", ".json")) and b"{{" in z.read(n)]
        if broken:
            sys.exit(f"Fehler: nicht ersetzte Platzhalter in {', '.join(broken)}")
    versions.add(manifest["version"])
    print(f"  {found[0]}  (Version {manifest['version']})")
if len(versions) != 1:
    sys.exit("Fehler: Die Versionen unterscheiden sich.")
PY

if [[ "$pruefen" == ja ]]; then
  command -v npx >/dev/null || stop "Für --pruefen wird Node.js gebraucht."
  npx --yes web-ext@10 lint -s dist/firefox
fi
echo "Fertig."
