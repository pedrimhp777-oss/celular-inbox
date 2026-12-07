// Gera o icone do app (Android + PWA) a partir de formas, sem imagem de entrada.
//   node tools/icon.mjs
//
// Desenho: tile azul com degrade e, no centro, uma seta branca descendo numa
// bandeja â€” "manda pro notebook". Sai em mipmap (legado + adaptativo) e nos
// PNGs do PWA na raiz.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { desenhar, salvarPng } from './png.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RES = path.join(RAIZ, 'app-android', 'res');

const AZUL_CLARO = [95, 145, 255];  // #5f91ff
const AZUL_ESCURO = [30, 74, 208];  // #1e4ad0
const BRANCO = [255, 255, 255];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// distancia assinada de um retangulo de cantos redondos (negativo dentro)
function sdfCaixa(px, py, x0, y0, x1, y1, raio) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const meiaW = (x1 - x0) / 2, meiaH = (y1 - y0) / 2;
  const r = Math.min(raio, meiaW, meiaH);
  const qx = Math.abs(px - cx) - (meiaW - r);
  const qy = Math.abs(py - cy) - (meiaH - r);
  const fora = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const dentro = Math.min(Math.max(qx, qy), 0);
  return fora + dentro - r;
}
function sdfTriangulo(px, py, ax, ay, bx, by, cx2, cy2) {
  // distancia assinada de um triangulo (aprox. boa o bastante para AA)
  const e = (x1, y1, x2, y2) => (px - x1) * (y2 - y1) - (py - y1) * (x2 - x1);
  const d1 = e(ax, ay, bx, by), d2 = e(bx, by, cx2, cy2), d3 = e(cx2, cy2, ax, ay);
  const dentro = (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
  const distAresta = (x1, y1, x2, y2) => {
    const vx = x2 - x1, vy = y2 - y1;
    const t = clamp01(((px - x1) * vx + (py - y1) * vy) / (vx * vx + vy * vy));
    return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
  };
  const d = Math.min(distAresta(ax, ay, bx, by), distAresta(bx, by, cx2, cy2), distAresta(cx2, cy2, ax, ay));
  return dentro ? -d : d;
}
const cobertura = (sd, suave) => clamp01(0.5 - sd / suave);

// desenha o icone inteiro num quadrado de lado `tam`
function icone(tam, opts) {
  const suave = 1.15 / tam;             // ~1px de antialias
  const tile = opts.tile;               // true: fundo preenche o quadro (adaptativo)
  const raio = opts.raio;               // canto do tile
  const escala = opts.escala;           // tamanho do glifo dentro do quadro

  return desenhar(tam, (x, y) => {
    const px = x / tam, py = y / tam;

    // gradiente diagonal + brilho suave no topo esquerdo
    const t = clamp01((px * 0.45 + py * 0.75));
    let r = AZUL_CLARO[0] + (AZUL_ESCURO[0] - AZUL_CLARO[0]) * t;
    let g = AZUL_CLARO[1] + (AZUL_ESCURO[1] - AZUL_CLARO[1]) * t;
    let b = AZUL_CLARO[2] + (AZUL_ESCURO[2] - AZUL_CLARO[2]) * t;
    const brilho = clamp01(1 - Math.hypot(px - 0.22, py - 0.16) / 0.85) * 0.35;
    r += (255 - r) * brilho; g += (255 - g) * brilho; b += (255 - b) * brilho;
    let cor = [r, g, b];
    let alfa = tile ? 1 : cobertura(sdfCaixa(px, py, 0.02, 0.02, 0.98, 0.98, raio), suave);

    // glifo: coordenadas no espaco do desenho
    const gx = (px - 0.5) / escala + 0.5;
    const gy = (py - 0.5) / escala + 0.5;

    const haste = sdfCaixa(gx, gy, 0.463, 0.245, 0.537, 0.470, 0.037);
    const ponta = sdfTriangulo(gx, gy, 0.500, 0.600, 0.385, 0.455, 0.615, 0.455);
    const bandeja = Math.min(
      sdfCaixa(gx, gy, 0.310, 0.700, 0.690, 0.775, 0.037),
      sdfCaixa(gx, gy, 0.310, 0.625, 0.385, 0.775, 0.037),
      sdfCaixa(gx, gy, 0.615, 0.625, 0.690, 0.775, 0.037)
    );
    const glifo = Math.min(haste, ponta, bandeja);
    const coberturaGlifo = cobertura(glifo, suave);
    if (coberturaGlifo > 0) {
      const w = 0.97; // branco levemente suave
      cor = [
        cor[0] + (BRANCO[0] * w - cor[0]) * coberturaGlifo,
        cor[1] + (BRANCO[1] * w - cor[1]) * coberturaGlifo,
        cor[2] + (BRANCO[2] * w - cor[2]) * coberturaGlifo,
      ];
      alfa = Math.max(alfa, coberturaGlifo);
    }
    return [cor[0], cor[1], cor[2], alfa];
  });
}

// glifo sozinho, transparente (foreground do adaptativo)
function soGlifo(tam, escala) {
  const suave = 1.15 / tam;
  return desenhar(tam, (x, y) => {
    const gx = (x / tam - 0.5) / escala + 0.5;
    const gy = (y / tam - 0.5) / escala + 0.5;
    const haste = sdfCaixa(gx, gy, 0.463, 0.245, 0.537, 0.470, 0.037);
    const ponta = sdfTriangulo(gx, gy, 0.500, 0.600, 0.385, 0.455, 0.615, 0.455);
    const bandeja = Math.min(
      sdfCaixa(gx, gy, 0.310, 0.700, 0.690, 0.775, 0.037),
      sdfCaixa(gx, gy, 0.310, 0.625, 0.385, 0.775, 0.037),
      sdfCaixa(gx, gy, 0.615, 0.625, 0.690, 0.775, 0.037)
    );
    const c = cobertura(Math.min(haste, ponta, bandeja), suave);
    if (c <= 0) return null;
    return [255, 255, 255, c];
  });
}

const DPI = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const SEGURO = 108 / 84; // foreground do adaptativo: glifo em ~84dp de 108dp

for (const [pasta, tam] of Object.entries(DPI)) {
  const dir = path.join(RES, 'mipmap-' + pasta);
  fs.mkdirSync(dir, { recursive: true });
  salvarPng(path.join(dir, 'ic_launcher.png'), tam, tam, icone(tam, { tile: false, raio: 0.235, escala: 1 }));
  const tamFg = Math.round(tam * 108 / 48);
  salvarPng(path.join(dir, 'ic_launcher_foreground.png'), tamFg, tamFg, soGlifo(tamFg, 1 / SEGURO));
}

fs.mkdirSync(path.join(RES, 'mipmap-anydpi-v26'), { recursive: true });
fs.writeFileSync(path.join(RES, 'mipmap-anydpi-v26', 'ic_launcher.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n' +
  '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
  '    <background>\n' +
  '        <gradient android:type="linear" android:angle="315"\n' +
  '            android:startColor="#5F91FF" android:centerColor="#3D6CF0" android:endColor="#1E4AD0" />\n' +
  '    </background>\n' +
  '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n' +
  '</adaptive-icon>\n');

// PWA
salvarPng(path.join(RAIZ, 'icon-192.png'), 192, 192, icone(192, { tile: false, raio: 0.235, escala: 1 }));
salvarPng(path.join(RAIZ, 'icon-512.png'), 512, 512, icone(512, { tile: false, raio: 0.235, escala: 1 }));

// previas para conferir
fs.mkdirSync(path.join(RAIZ, 'build'), { recursive: true });
salvarPng(path.join(RAIZ, 'build', 'icon-preview.png'), 512, 512, icone(512, { tile: false, raio: 0.235, escala: 1 }));
{
  // composicao: fundo em gradiente + glifo por cima, pra ver como o Android monta
  const fundo = icone(432, { tile: true, raio: 0, escala: 0.001 });
  const glifo = soGlifo(432, 1 / SEGURO);
  const misturado = Buffer.from(fundo);
  for (let i = 0; i < misturado.length; i += 4) {
    const a = glifo[i + 3] / 255;
    if (a <= 0) continue;
    misturado[i] = Math.round(glifo[i] * a + misturado[i] * (1 - a));
    misturado[i + 1] = Math.round(glifo[i + 1] * a + misturado[i + 1] * (1 - a));
    misturado[i + 2] = Math.round(glifo[i + 2] * a + misturado[i + 2] * (1 - a));
  }
  // recorta o circulo que os launchers costumam usar
  const circulo = desenhar(432, (x, y) => {
    const d = Math.hypot(x - 216, y - 216);
    const c = clamp01((216 - d) / 1.2);
    if (c <= 0) return null;
    const i = (Math.floor(y) * 432 + Math.floor(x)) * 4;
    return [misturado[i], misturado[i + 1], misturado[i + 2], c];
  });
  salvarPng(path.join(RAIZ, 'build', 'icon-preview-adaptativo.png'), 432, 432, circulo);
}

console.log('icones gerados');
