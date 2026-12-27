#!/bin/zsh
# Charakuru launcher for macOS: double-click to start the app and open it in the browser.
cd "$(dirname "$0")"
node_bin=$(command -v node)
for candidate in /opt/homebrew/bin/node /usr/local/bin/node; do
  [[ -z "$node_bin" && -x "$candidate" ]] && node_bin="$candidate"
done
if [[ -z "$node_bin" ]]; then
  echo 'Node.js が見つかりません。https://nodejs.org/ から LTS 版（22 以上）を入れてから、もう一度開いてください。'
  echo 'Node.js was not found. Install the LTS version (22 or later) from https://nodejs.org/ and open this file again.'
  read -r '?Enter で閉じる / Press Enter to close'
  exit 1
fi
if ! "$node_bin" -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)"; then
  echo "Node.js 22 以上が必要です（今は $("$node_bin" --version)）。https://nodejs.org/ から LTS 版を入れてから、もう一度開いてください。"
  echo "Node.js 22 or later is required (found $("$node_bin" --version)). Install the LTS version from https://nodejs.org/ and open this file again."
  read -r '?Enter で閉じる / Press Enter to close'
  exit 1
fi
"$node_bin" scripts/launch.mjs || read -r '?Enter で閉じる / Press Enter to close'
