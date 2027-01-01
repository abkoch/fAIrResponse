#!/usr/bin/env bash
# Erzeugte Dateien (README, Lizenz, Anleitung, docs) übernehmen, falls sie sich geändert haben.
set -euo pipefail
git add -A
if git diff --cached --quiet; then echo "Nichts zu übernehmen."; exit 0; fi
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -m "$1"
git push
