// Move os arquivos que ficaram soltos na raiz de arquivos/ para as pastas
// AAAAMM (mesmo esquema que o upload novo usa) e acerta os thumbnails.
//   node tools/migrar-meses.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(RAIZ, 'arquivos');
const THUMBS = path.join(RAIZ, 'thumbs');

let movidos = 0;
let thumbs = 0;
for (const nome of fs.readdirSync(DIR, { withFileTypes: true })) {
  if (!nome.isFile()) continue;
  const m = /^(\d{4})(\d{2})\d{2}-\d{6}__/.exec(nome.name);
  const mes = m ? m[1] + '-' + m[2] : 'sem-data';
  const destino = path.join(DIR, mes);
  fs.mkdirSync(destino, { recursive: true });
  const alvo = path.join(destino, nome.name);
  if (fs.existsSync(alvo)) { console.log('ja existe, pulei: ' + nome.name); continue; }
  fs.renameSync(path.join(DIR, nome.name), alvo);
  movidos++;

  const thumbVelho = path.join(THUMBS, nome.name);
  const thumbNovo = path.join(THUMBS, mes + '_' + nome.name);
  if (fs.existsSync(thumbVelho)) {
    try { fs.renameSync(thumbVelho, thumbNovo); thumbs++; } catch (e) { }
  }
}

console.log(`movidos: ${movidos} arquivo(s), ${thumbs} thumb(s)`);
