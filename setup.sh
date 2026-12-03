#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo 'Node.js 24.15以上（24系）をインストールしてください。'; exit 1; }
command -v npm >/dev/null || { echo 'npmが見つかりません。'; exit 1; }
node -e 'if((()=>{const [major,minor]=process.versions.node.split(".").map(Number);return major!==24||minor<15})()){console.error("Node.js 24.15以上（24系）が必要です。");process.exit(1)}'
npm ci --no-audit --no-fund
npm test
npm run build
npm run dev
