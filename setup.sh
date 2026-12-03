#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo 'Node.js 22以上をインストールしてください。'; exit 1; }
command -v npm >/dev/null || { echo 'npmが見つかりません。'; exit 1; }
node -e 'if(Number(process.versions.node.split(".")[0])<22){console.error("Node.js 22以上が必要です。");process.exit(1)}'
npm install --no-audit --no-fund
npm test
npm run build
npm run dev
