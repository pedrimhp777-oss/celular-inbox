// Escreve PNG sem depender de nada: desenha num buffer RGBA e codifica com zlib.
//   import { desenhar, salvarPng } from './png.mjs'
//   desenhar(512, function (x, y, r, g, b, a) { ... })  -> mistura over
import fs from 'node:fs';
import zlib from 'node:zlib';

const CRC = (function () {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return function (buf) {
    let c = -1;
    for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
})();

function chunk(tipo, dados) {
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length, 0);
  const corpo = Buffer.concat([Buffer.from(tipo, 'latin1'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(CRC(corpo), 0);
  return Buffer.concat([tam, corpo, crc]);
}

export function salvarPng(arquivo, w, h, rgba) {
  const cbc = { r: 0, g: 0, b: 0, a: 0 };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;   // bits por canal
  ihdr[9] = 6;   // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const linhas = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    linhas[y * (w * 4 + 1)] = 0; // filtro none
    rgba.copy(linhas, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(linhas, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(arquivo, png);
  return png.length;
}

// pinta misturando "over"; fn recebe coordenadas no centro do pixel inteiro
export function desenhar(tam, fn) {
  const rgba = Buffer.alloc(tam * tam * 4);
  for (let y = 0; y < tam; y++) {
    for (let x = 0; x < tam; x++) {
      const p = fn(x + 0.5, y + 0.5);
      const i = (y * tam + x) * 4;
      if (!p) continue;
      let r = p[0], g = p[1], b = p[2], a = p[3] === undefined ? 1 : p[3];
      // sobre fundo transparente, guarda direto (premultiply nao; PNG espera straight)
      rgba[i] = Math.round(Math.min(255, Math.max(0, r)));
      rgba[i + 1] = Math.round(Math.min(255, Math.max(0, g)));
      rgba[i + 2] = Math.round(Math.min(255, Math.max(0, b)));
      rgba[i + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
    }
  }
  return rgba;
}
