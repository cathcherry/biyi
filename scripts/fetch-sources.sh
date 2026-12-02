#!/usr/bin/env bash
# Downloads the raw linguistic sources into data-src/ (already included in the project; use to refresh).
set -euo pipefail
cd "$(dirname "$0")/../data-src"
base="https://raw.githubusercontent.com/glxxyz/hskhsk.com/main/data/lists"
for i in 1 2 3 4 5 6; do
  curl -fsSL -o "hsk2012_L$i.txt" "$base/HSK%20Official%20With%20Definitions%202012%20L$i.txt"
done
curl -fsSLO https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt
curl -fsSL -o cedict_ts.u8 https://raw.githubusercontent.com/cschiller/zhongwen/master/data/cedict_ts.u8
echo "ok"
