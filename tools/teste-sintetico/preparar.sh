#!/usr/bin/env bash
# Prepara dados/ (rostos, página e scripts compilados). Uso: ICT_FACEKIT=/caminho/ict-facekit ./preparar.sh
set -euo pipefail
cd "$(dirname "$0")"
: "${ICT_FACEKIT:?defina ICT_FACEKIT com a pasta do clone de https://github.com/ICT-VGL/ICT-FaceKit}"
mkdir -p dados/www/people dados/antigo dados/npm
[ -d dados/npm/node_modules/three ] || npm install --prefix dados/npm --no-save three@0.170 esbuild@0.25 playwright
# Geometria anterior à correção da pose, para comparar antes e depois.
git show f880d28:apps/mobile/modules/medicao/src/nucleo/geometria.ts |
  sed "s#from './#from '../../../../apps/mobile/modules/medicao/src/nucleo/#" > dados/antigo/geometria.ts
python3 src/modelo_ict.py dados
python3 src/pessoas.py dados dados/www "${PESSOAS:-240}"
ESB=dados/npm/node_modules/.bin/esbuild
"$ESB" src/pagina.ts --bundle --format=esm --outfile=dados/www/page.js '--external:/mp/*' "--alias:three=$PWD/dados/npm/node_modules/three" --log-level=warning
"$ESB" src/analise.ts src/varredura.ts src/limbo.ts src/tecnicas.ts src/cenarios.ts --bundle --platform=node --outdir=dados --out-extension:.js=.cjs --log-level=warning
