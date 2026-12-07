const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFile } = require('child_process');

const PORT = 8099;
const DIR = path.join(__dirname, 'arquivos');
const THUMB_DIR = path.join(__dirname, 'thumbs');
const MSGFILE = path.join(__dirname, 'mensagens.log');
const CONFIGFILE = path.join(__dirname, 'config.json');
fs.mkdirSync(DIR, { recursive: true });
fs.mkdirSync(THUMB_DIR, { recursive: true });
const MAX_TOTAL = 300 * 1024 * 1024;
const MAX_FILE = 50 * 1024 * 1024;
const PIN = (function () { try { return JSON.parse(fs.readFileSync(CONFIGFILE, 'utf8')).pin || ''; } catch (e) { return ''; } })();
const PKG = (function () { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')); } catch (e) { return { version: '1.0.0' }; } })();

const PROJECTS = path.join(os.homedir(), '.deepai-code', 'projects');

const AGENTS_BLOCK = [
  '<!-- celular-inbox -->',
  '## Arquivos e recados do celular',
  '',
  'O Pedro manda arquivos do celular (prints, fotos, PDFs) e recados de texto por uma pasta local.',
  'Quando ele disser "olha o que eu mandei pelo celular", leia essa pasta em vez de pedir anexo.',
  '',
  '- Arquivos: `C:\\Users\\pedro\\celular-inbox\\arquivos` (nome = AAAAMMDD-HHMMSS__nome-original.ext)',
  '- Recados de texto: `C:\\Users\\pedro\\celular-inbox\\mensagens.log` (um JSON por linha)',
  '- Documentacao: `C:\\Users\\pedro\\celular-inbox\\LEIA-ME.md`',
  '- Pagina/servidor opcional: http://192.168.3.12:8099 (porta 8099, so rede local)',
  '',
  'Regras:',
  '- Pedido vago ("o print que mandei") = ler o arquivo mais recente da pasta.',
  '- Nunca apagar nada dessa pasta sem o Pedro pedir explicitamente.',
  '<!-- /celular-inbox -->'
].join('\n');

function seedProjectAgents() {
  let dirs = [];
  try { dirs = fs.readdirSync(PROJECTS, { withFileTypes: true }); } catch (e) { return; }
  dirs.forEach(function (d) {
    if (!d.isDirectory()) return;
    const file = path.join(PROJECTS, d.name, 'AGENTS.md');
    let cur = '';
    try { cur = fs.readFileSync(file, 'utf8'); } catch (e) { cur = ''; }
    if (cur.indexOf('<!-- celular-inbox -->') !== -1) return;
    const add = (cur.trim() ? cur.trimEnd() + '\n\n' : '') + AGENTS_BLOCK + '\n';
    try { fs.writeFileSync(file, add); console.log('AGENTS.md atualizado em ' + d.name); } catch (e) { }
  });
}

// ---- helpers ----
function tsParts() {
  const d = new Date();
  const p = function (n) { return String(n).padStart(2, '0'); };
  return String(d.getFullYear()) + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
function whenText(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const p = function (n) { return String(n).padStart(2, '0'); };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function extFor(type) {
  if (!type) return '';
  if (type.indexOf('image/png') === 0) return '.png';
  if (type.indexOf('image/jpeg') === 0) return '.jpg';
  if (type.indexOf('image/webp') === 0) return '.webp';
  if (type.indexOf('image/gif') === 0) return '.gif';
  if (type.indexOf('image/heic') === 0) return '.heic';
  if (type.indexOf('video/mp4') === 0) return '.mp4';
  if (type.indexOf('video/quicktime') === 0) return '.mov';
  if (type.indexOf('application/pdf') === 0) return '.pdf';
  return '';
}
function mimeFor(name) {
  const e = path.extname(name).toLowerCase();
  if (e === '.png') return 'image/png';
  if (e === '.jpg' || e === '.jpeg') return 'image/jpeg';
  if (e === '.webp') return 'image/webp';
  if (e === '.gif') return 'image/gif';
  if (e === '.heic') return 'image/heic';
  if (e === '.mp4') return 'video/mp4';
  if (e === '.mov') return 'video/quicktime';
  if (e === '.pdf') return 'application/pdf';
  if (e === '.txt') return 'text/plain; charset=utf-8';
  if (e === '.html' || e === '.htm') return 'text/html; charset=utf-8';
  if (e === '.md') return 'text/plain; charset=utf-8';
  if (e === '.json') return 'application/json';
  return 'application/octet-stream';
}
function kindFor(name) {
  const e = path.extname(name).toLowerCase();
  if (e === '.png' || e === '.jpg' || e === '.jpeg' || e === '.webp' || e === '.gif') return 'image';
  if (e === '.mp4' || e === '.mov') return 'video';
  return 'other';
}
function safeName(raw) {
  let s = String(raw || 'arquivo');
  try { s = decodeURIComponent(s); } catch (e) { }
  // Allow subfolder paths (YYYY-MM/filename) but sanitize each part
  const parts = s.split(/[\\/]/).filter(function (p) { return p && p !== '.' && p !== '..'; });
  const cleaned = parts.map(function (p) {
    p = p.replace(/[:*?"<>|]/g, '-');
    p = p.replace(/\s+/g, ' ').trim();
    if (!p) p = 'arquivo';
    if (p.length > 120) { const e2 = path.extname(p).slice(0, 10); p = p.slice(0, 110) + e2; }
    return p;
  });
  if (cleaned.length === 0) return 'arquivo';
  return cleaned.join('/');
}
function resolveInDir(raw) {
  const name = safeName(raw);
  const full = path.resolve(DIR, name);
  const rel = path.relative(path.resolve(DIR), full);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return { name: name, full: full };
}
function fmtSize(n) { if (!n) return '0 B'; if (n < 1024) return n + ' B'; if (n < 1048576) return Math.round(n / 1024) + ' KB'; return (n / 1048576).toFixed(1) + ' MB'; }

function msgLines() {
  let raw = '';
  try { raw = fs.readFileSync(MSGFILE, 'utf8'); } catch (e) { return []; }
  return raw.split('\n').filter(function (l) { return l.trim(); });
}
function readMessages(limit) {
  const lines = msgLines();
  const out = [];
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
    try { out.push(JSON.parse(lines[i])); } catch (e) { }
  }
  return out;
}

// ---- listFiles with date organization + search + type filter ----
// A varredura do disco fica em cache por 2s: buscar/paginar deixa de fazer
// um stat por arquivo em cada request.
let cacheDisco = { quando: 0, itens: [], totalBytes: 0 };
function varrerDisco() {
  const agora = Date.now();
  if (agora - cacheDisco.quando < 2000) return cacheDisco;
  const itens = [];
  let totalBytes = 0;
  function walk(dir, prefix) {
    let names = [];
    try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    names.forEach(function (entry) {
      if (entry.name.charAt(0) === '.') return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, prefix ? prefix + '/' + entry.name : entry.name);
      } else {
        let st = null;
        try { st = fs.statSync(full); } catch (e) { return; }
        if (!st || !st.isFile()) return;
        const relName = prefix ? prefix + '/' + entry.name : entry.name;
        totalBytes += st.size;
        itens.push({ name: relName, size: st.size, mtime: st.mtimeMs });
      }
    });
  }
  walk(DIR, '');
  cacheDisco = { quando: agora, itens: itens, totalBytes: totalBytes };
  return cacheDisco;
}
function esquecerDisco() { cacheDisco.quando = 0; }
function totalGuardado() { return varrerDisco().totalBytes; }

function listFiles(opts) {
  opts = opts || {};
  const searchTerm = opts.search || '';
  const typeFilter = opts.type || '';
  const dateFrom = opts.dateFrom || '';
  const dateTo = opts.dateTo || '';
  const desde = dateFrom ? new Date(dateFrom).getTime() : 0;
  const ate = dateTo ? new Date(dateTo).getTime() : 0;
  const busca = searchTerm.toLowerCase();
  const result = varrerDisco().itens.filter(function (f) {
    if (busca && f.name.toLowerCase().indexOf(busca) === -1) return false;
    if (typeFilter && kindFor(f.name) !== typeFilter) return false;
    if (desde && f.mtime < desde) return false;
    if (ate && f.mtime > ate) return false;
    return true;
  });
  return result.sort(function (a, b) { return b.mtime - a.mtime; });
}

// ---- SSE + WebSocket clients ----
const sseClients = new Set();
const wsClients = new Set();

function broadcast(event, data) {
  const msg = 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n';
  sseClients.forEach(function (res) {
    try { res.write(msg); } catch (e) { sseClients.delete(res); }
  });
  // WebSocket broadcast
  const wsMsg = JSON.stringify({ event: event, data: data });
  wsClients.forEach(function (ws) {
    try { wsSend(ws, wsMsg); } catch (e) { wsClients.delete(ws); }
  });
}

// ---- WebSocket helpers ----
function wsAcceptKey(key) {
  return crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
}

function wsSend(socket, text) {
  const buf = Buffer.from(text, 'utf8');
  const len = buf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  socket.write(Buffer.concat([header, buf]));
}

function wsParseFrame(buffer) {
  if (buffer.length < 2) return null;
  const firstByte = buffer[0];
  const secondByte = buffer[1];
  const fin = (firstByte & 0x80) !== 0;
  const opcode = firstByte & 0x0F;
  const masked = (secondByte & 0x80) !== 0;
  let payloadLen = secondByte & 0x7F;
  let offset = 2;
  if (payloadLen === 126) {
    if (buffer.length < 4) return null;
    payloadLen = buffer.readUInt16BE(2);
    offset = 4;
  } else if (payloadLen === 127) {
    if (buffer.length < 10) return null;
    payloadLen = Number(buffer.readBigUInt64BE(2));
    offset = 10;
  }
  // o servidor so recebe ping/close: um cliente nao pode pedir 2 GB de buffer
  if (payloadLen > 65536) return { opcode: 0x8, payload: Buffer.alloc(0), totalLength: buffer.length, fin: true };
  let maskKey = null;
  if (masked) {
    if (buffer.length < offset + 4) return null;
    maskKey = buffer.slice(offset, offset + 4);
    offset += 4;
  }
  if (buffer.length < offset + payloadLen) return null;
  const payload = Buffer.from(buffer.slice(offset, offset + payloadLen));
  if (masked && maskKey) {
    for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i % 4];
  }
  return { opcode: opcode, payload: payload, totalLength: offset + payloadLen, fin: fin };
}

// ---- handlers ----
function handleRecent(res, query) {
  const search = query.get('search') || '';
  const type = query.get('type') || '';
  const dateFrom = query.get('date_from') || '';
  const dateTo = query.get('date_to') || '';
  const all = listFiles({ search: search, type: type, dateFrom: dateFrom, dateTo: dateTo });
  const total = all.reduce(function (s, f) { return s + f.size; }, 0);
  const page = parseInt(query.get('page') || '1', 10) || 1;
  const perPage = parseInt(query.get('per_page') || '40', 10) || 40;
  const start = (page - 1) * perPage;
  const files = all.slice(start, start + perPage).map(function (f) {
    return { name: f.name, size: f.size, when: whenText(f.mtime), kind: kindFor(f.name), url: '/file/' + encodeURIComponent(f.name), thumb: '/thumb/' + encodeURIComponent(f.name) };
  });
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ files: files, count: all.length, total: total, page: page, per_page: perPage, total_pages: Math.ceil(all.length / perPage), search: search, type: type }));
}

function handleMessages(req, res) {
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ messages: readMessages(40) }));
}

function handleMessagePost(req, res) {
  const pedacos = [];
  let tamanho = 0;
  req.on('data', function (c) {
    tamanho += c.length;
    if (tamanho > 200000) { req.destroy(); return; }
    pedacos.push(c);
  });
  req.on('end', function () {
    // junta os pedacos antes de decodificar: string + chunk quebra acento em UTF-8
    const bruto = Buffer.concat(pedacos).toString('utf8');
    let text = '';
    try { text = JSON.parse(bruto).text || ''; } catch (e) { text = bruto; }
    text = String(text).trim().slice(0, 4000);
    if (!text) { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false })); return; }
    const msg = { id: Date.now(), when: whenText(Date.now()), text: text };
    try { fs.appendFileSync(MSGFILE, JSON.stringify(msg) + '\n'); } catch (e) { }
    console.log('recado: ' + text.slice(0, 80));
    broadcast('message', msg);
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, msg: msg }));
  });
}

function handleMessageDelete(req, res, id) {
  const lines = msgLines();
  const keep = lines.filter(function (l) {
    try { return String(JSON.parse(l).id) !== String(id); } catch (e) { return true; }
  });
  try { fs.writeFileSync(MSGFILE, keep.map(function (l) { return l + '\n'; }).join('')); } catch (e) { }
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ ok: true }));
}

function handleUpload(req, res) {
  const hdr = req.headers['x-filename'] || 'arquivo';
  let name = path.basename(safeName(hdr));
  if (name.indexOf('.') === -1) name = name + extFor(req.headers['content-type']);
  const agora0 = totalGuardado();
  if (agora0 > MAX_TOTAL) {
    res.writeHead(507, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: false, error: 'sem espaco: a pasta passou de ' + Math.round(MAX_TOTAL / 1048576) + ' MB' }));
    return;
  }
  const now = new Date();
  const subfolder = String(now.getFullYear()) + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const targetDir = path.join(DIR, subfolder);
  fs.mkdirSync(targetDir, { recursive: true });
  const final = tsParts() + '__' + name;
  const tmp = path.join(targetDir, '.part-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7));
  const ws = fs.createWriteStream(tmp);
  let size = 0;
  let dead = false;
  let resposta = 0;
  function abortar(status, texto) {
    if (dead) return;
    dead = true;
    resposta = status;
    try { req.unpipe(ws); } catch (e) { }
    try { ws.destroy(); } catch (e) { }
    try { fs.unlinkSync(tmp); } catch (e) { }
    if (!res.headersSent) {
      res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(JSON.stringify({ ok: false, error: texto }));
    }
  }
  req.on('data', function (chunk) {
    if (dead) return;
    size += chunk.length;
    if (size > MAX_FILE) abortar(413, 'arquivo maior que ' + Math.round(MAX_FILE / 1048576) + ' MB');
    else if (agora0 + size > MAX_TOTAL) abortar(507, 'sem espaco: a pasta passou de ' + Math.round(MAX_TOTAL / 1048576) + ' MB');
  });
  req.on('aborted', function () { abortar(499, 'upload cancelado'); });
  req.on('error', function () { abortar(500, 'falha no upload'); });
  req.pipe(ws);
  ws.on('finish', function () {
    if (dead) return;
    try { fs.renameSync(tmp, path.join(targetDir, final)); } catch (e) { }
    esquecerDisco();
    const relName = subfolder + '/' + final;
    // thumbnail em segundo plano: ffmpeg nao pode travar o servidor
    if (kindFor(final) === 'image') {
      gerarThumb(path.join(targetDir, final), path.join(THUMB_DIR, relName.replace(/\//g, '_')));
    }
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, name: relName, size: size }));
    console.log('recebido: ' + relName + ' (' + size + ' bytes)');
    broadcast('file', { name: relName, size: size, when: whenText(Date.now()), kind: kindFor(final) });
  });
  ws.on('error', function () {
    try { fs.unlinkSync(tmp); } catch (e) { }
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
    }
  });
}

function gerarThumb(src, dest) {
  return new Promise(function (ok) {
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      execFile('ffmpeg', ['-i', src, '-vf', 'scale=200:-1', '-q:v', '5', '-y', dest],
        { timeout: 15000, windowsHide: true }, function () { ok(); });
    } catch (e) { ok(); }
  });
}

function handleFile(req, res, raw) {
  const r = resolveInDir(raw);
  if (!r) { res.writeHead(400); res.end('nome invalido'); return; }
  let st = null;
  try { st = fs.statSync(r.full); } catch (e) { }
  if (!st || !st.isFile()) { res.writeHead(404); res.end('nao achei'); return; }
  const mime = mimeFor(r.name);
  const isText = mime.indexOf('text/') === 0 || mime === 'application/json';
  const headers = { 'content-type': mime, 'content-length': st.size, 'cache-control': 'no-store', 'access-control-allow-origin': '*' };
  if (isText) {
    const accept = req.headers['accept-encoding'] || '';
    if (accept.indexOf('gzip') !== -1) {
      // sem content-length: o tamanho compactado nao e o do arquivo
      delete headers['content-length'];
      headers['content-encoding'] = 'gzip';
      res.writeHead(200, headers);
      fs.createReadStream(r.full).pipe(zlib.createGzip()).on('error', function () { try { res.end(); } catch (e) { } }).pipe(res);
      return;
    }
  }
  res.writeHead(200, headers);
  fs.createReadStream(r.full).pipe(res);
}

function handleThumb(req, res, raw) {
  const r = resolveInDir(raw);
  if (!r) { res.writeHead(400); res.end('nome invalido'); return; }
  const thumbName = r.name.replace(/\//g, '_');
  const thumbPath = path.join(THUMB_DIR, thumbName);
  // se a imagem foi trocada (ou o app subiu sem ffmpeg), refaz o thumb
  let atual = false;
  try {
    const st = fs.statSync(r.full);
    const stThumb = fs.statSync(thumbPath);
    atual = stThumb.mtimeMs >= st.mtimeMs;
  } catch (e) { atual = false; }
  const servir = function () {
    if (fs.existsSync(thumbPath)) {
      const st = fs.statSync(thumbPath);
      res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': st.size, 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*' });
      fs.createReadStream(thumbPath).pipe(res);
    } else {
      handleFile(req, res, raw); // fallback: serve o original
    }
  };
  if (atual || kindFor(r.name) !== 'image') { servir(); return; }
  gerarThumb(r.full, thumbPath).then(servir, servir);
}

function handleDelete(req, res, raw) {
  const r = resolveInDir(raw);
  if (!r) { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false })); return; }
  let ok = false;
  try { fs.unlinkSync(r.full); ok = true; } catch (e) { ok = false; }
  // also delete thumbnail
  try { fs.unlinkSync(path.join(THUMB_DIR, r.name.replace(/\//g, '_'))); } catch (e) { }
  if (ok) { console.log('apagado: ' + r.name); esquecerDisco(); broadcast('delete', { name: r.name }); }
  res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ ok: ok, name: r.name }));
}

function handleClear(req, res) {
  let removed = 0;
  listFiles({}).forEach(function (f) {
    try { fs.unlinkSync(path.join(DIR, f.name)); removed++; } catch (e) { }
    try { fs.unlinkSync(path.join(THUMB_DIR, f.name.replace(/\//g, '_'))); } catch (e) { }
  });
  // remove as pastas de mes que ficaram vazias
  try {
    fs.readdirSync(DIR, { withFileTypes: true }).forEach(function (e) {
      if (!e.isDirectory()) return;
      const p = path.join(DIR, e.name);
      try { if (fs.readdirSync(p).length === 0) fs.rmdirSync(p); } catch (erro) { }
    });
  } catch (e) { }
  esquecerDisco();
  console.log('limpou: ' + removed + ' arquivo(s)');
  broadcast('clear', { removed: removed });
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ ok: true, removed: removed }));
}

// ---- PWA ----
const MANIFEST = JSON.stringify({
  name: "Celular Inbox",
  short_name: "Inbox",
  description: "Envie arquivos e recados do celular para o notebook",
  start_url: "/",
  display: "standalone",
  background_color: "#0b0d12",
  theme_color: "#2f6df6",
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" }
  ]
});

const SW_VER = 'v4';
const SW = `self.addEventListener('install', function(e) { e.waitUntil(caches.open('inbox-${SW_VER}').then(function(cache) { return cache.addAll(['/']); }).then(function(){ return self.skipWaiting(); })); });
self.addEventListener('activate', function(e) { e.waitUntil(caches.keys().then(function(ks) { return Promise.all(ks.filter(function(k) { return k !== 'inbox-${SW_VER}'; }).map(function(k) { return caches.delete(k); })); }).then(function(){ return self.clients.claim(); })); });
self.addEventListener('fetch', function(e) { if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(function() { return caches.match('/'); })); return; } e.respondWith(caches.match(e.request).then(function(r) { return r || fetch(e.request); })); });`;

// ---- PIN check ----
const PIN_HASH = PIN ? crypto.createHash('sha256').update('celular-inbox:' + PIN).digest('hex') : '';
function lerCookie(req, nome) {
  const bruto = req.headers.cookie || '';
  const partes = bruto.split(';');
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i].trim();
    if (p.indexOf(nome + '=') === 0) return decodeURIComponent(p.slice(nome.length + 1));
  }
  return '';
}
function checkPin(req) {
  if (!PIN) return true;
  const header = String(req.headers['x-pin'] || '');
  if (header && header === PIN) return true;
  return lerCookie(req, 'inbox_pin') === PIN_HASH;
}

function handlePinPost(req, res) {
  const pedacos = [];
  req.on('data', function (c) { pedacos.push(c); if (pedacos.length > 64) req.destroy(); });
  req.on('end', function () {
    let pin = '';
    try { pin = String(JSON.parse(Buffer.concat(pedacos).toString('utf8')).pin || ''); } catch (e) { }
    if (PIN && pin === PIN) {
      res.writeHead(200, {
        'content-type': 'application/json',
        'set-cookie': 'inbox_pin=' + PIN_HASH + '; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax',
        'access-control-allow-origin': '*'
      });
      res.end(JSON.stringify({ ok: true }));
    } else {
      res.writeHead(401, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(JSON.stringify({ ok: false, error: 'PIN errado' }));
    }
  });
}

const server = http.createServer(function (req, res) {
  const u = new URL(req.url, 'http://localhost');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,x-filename,x-pin'
    });
    res.end();
    return;
  }

  // SSE endpoint
  if (req.method === 'GET' && u.pathname === '/api/events') {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      'connection': 'keep-alive',
      'access-control-allow-origin': '*'
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);
    req.on('close', function () { sseClients.delete(res); });
    return;
  }

  // PIN check
  if (req.method === 'POST' && u.pathname === '/api/pin') { handlePinPost(req, res); return; }
  const livreDePin = u.pathname === '/manifest.json' || u.pathname === '/sw.js' || u.pathname === '/api/version' || u.pathname === '/api/events' || u.pathname === '/icon-192.png' || u.pathname === '/icon-512.png';
  if (PIN && !checkPin(req) && !livreDePin) {
    res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: false, error: 'PIN required', pin_required: true }));
    return;
  }

  if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
    try {
      const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end('index.html nao encontrado');
    }
    return;
  }
  if (req.method === 'GET' && u.pathname === '/manifest.json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(MANIFEST);
    return;
  }
  if (req.method === 'GET' && u.pathname === '/sw.js') {
    res.writeHead(200, { 'content-type': 'application/javascript' });
    res.end(SW);
    return;
  }
  if (req.method === 'GET' && u.pathname === '/icon-192.png') {
    const iconPath = path.join(__dirname, 'icon-192.png');
    try {
      const data = fs.readFileSync(iconPath);
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(data);
    } catch (e) { res.writeHead(404); res.end(); }
    return;
  }
  if (req.method === 'GET' && u.pathname === '/icon-512.png') {
    const iconPath = path.join(__dirname, 'icon-512.png');
    try {
      const data = fs.readFileSync(iconPath);
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(data);
    } catch (e) { res.writeHead(404); res.end(); }
    return;
  }
  if (req.method === 'GET' && u.pathname === '/api/version') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ version: PKG.version, name: PKG.name }));
    return;
  }
  if (req.method === 'GET' && u.pathname === '/api/recent') { handleRecent(res, u.searchParams); return; }
  if (req.method === 'GET' && u.pathname === '/api/messages') { handleMessages(req, res); return; }
  if (req.method === 'POST' && u.pathname === '/api/messages') { handleMessagePost(req, res); return; }
  if (req.method === 'DELETE' && u.pathname === '/api/messages') { handleMessageDelete(req, res, u.searchParams.get('id')); return; }
  if (req.method === 'GET' && u.pathname.indexOf('/file/') === 0) { handleFile(req, res, u.pathname.slice(6)); return; }
  if (req.method === 'GET' && u.pathname.indexOf('/thumb/') === 0) { handleThumb(req, res, u.pathname.slice(7)); return; }
  if (req.method === 'POST' && u.pathname === '/upload') { handleUpload(req, res); return; }
  if (req.method === 'DELETE' && u.pathname === '/api/file') { handleDelete(req, res, u.searchParams.get('name')); return; }
  if (req.method === 'POST' && u.pathname === '/api/clear') { handleClear(req, res); return; }
  if (req.method === 'GET' && u.pathname === '/android') {
    const apkPath = path.join(__dirname, 'android', 'celularinbox.apk');
    try {
      const st = fs.statSync(apkPath);
      res.writeHead(200, { 'content-type': 'application/vnd.android.package-archive', 'content-length': st.size, 'content-disposition': 'attachment; filename="CelularInbox.apk"' });
      fs.createReadStream(apkPath).pipe(res);
    } catch (e) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('APK nao encontrado. Rode: node tools/build-apk.mjs');
    }
    return;
  }
  if (u.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('nao encontrado');
});

// ---- WebSocket upgrade handling ----
server.on('upgrade', function (req, socket, head) {
  if (req.url !== '/ws') { socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n' +
    '\r\n'
  );
  wsClients.add(socket);
  let buffer = Buffer.alloc(0);
  socket.on('data', function (data) {
    buffer = Buffer.concat([buffer, data]);
    while (true) {
      const frame = wsParseFrame(buffer);
      if (!frame) break;
      buffer = buffer.slice(frame.totalLength);
      if (frame.opcode === 0x8) { // close
        socket.end();
        wsClients.delete(socket);
        return;
      }
      if (frame.opcode === 0x9) { // ping -> pong
        const pong = Buffer.alloc(2 + frame.payload.length);
        pong[0] = 0x8A;
        pong[1] = frame.payload.length;
        frame.payload.copy(pong, 2);
        socket.write(pong);
      }
      // text frames (0x1) are incoming messages - ignore for now (server is push-only)
    }
  });
  socket.on('close', function () { wsClients.delete(socket); });
  socket.on('error', function () { wsClients.delete(socket); });
});

server.on('error', function (e) {
  console.log('erro no servidor: ' + e.message);
  process.exit(1);
});

setTimeout(seedProjectAgents, 1200);
setInterval(seedProjectAgents, 300000);

// sobras de upload interrompido (queda de conexao, app fechado no meio)
function limparRestos() {
  let n = 0;
  try {
    fs.readdirSync(DIR, { withFileTypes: true }).forEach(function (e) {
      if (!e.isDirectory() || e.name.charAt(0) === '.') return;
      const pasta = path.join(DIR, e.name);
      try {
        fs.readdirSync(pasta).forEach(function (nome) {
          if (nome.indexOf('.part-') !== 0) return;
          const full = path.join(pasta, nome);
          try {
            const st = fs.statSync(full);
            if (Date.now() - st.mtimeMs > 3600000) { fs.unlinkSync(full); n++; }
          } catch (erro) { }
        });
      } catch (erro) { }
    });
  } catch (e) { }
  if (n) console.log('restos de upload apagados: ' + n);
  // thumb de arquivo que nao existe mais (apagado por fora do servidor)
  let orfaos = 0;
  try {
    const vivos = new Set(varrerDisco().itens.map(function (f) { return f.name.replace(/\//g, '_'); }));
    fs.readdirSync(THUMB_DIR).forEach(function (nome) {
      if (nome.charAt(0) === '.') return;
      if (vivos.has(nome)) return;
      try { fs.unlinkSync(path.join(THUMB_DIR, nome)); orfaos++; } catch (e) { }
    });
  } catch (e) { }
  if (orfaos) console.log('thumbs orfaos apagados: ' + orfaos);
}
limparRestos();

server.listen(PORT, '0.0.0.0', function () {
  const ifs = os.networkInterfaces();
  Object.keys(ifs).forEach(function (k) {
    (ifs[k] || []).forEach(function (i) {
      if (i.family === 'IPv4' && !i.internal) console.log('no celular: http://' + i.address + ':' + PORT);
    });
  });
  console.log('pasta: ' + DIR);
  console.log('PIN: ' + (PIN ? 'configurado' : 'desativado (sem config.json)'));
  console.log('Limite por arquivo: ' + Math.round(MAX_FILE / 1024 / 1024) + ' MB');
  console.log('Versao: ' + PKG.version);
});
