const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const PORT = 8099;
const DIR = path.join(__dirname, 'arquivos');
const MSGFILE = path.join(__dirname, 'mensagens.log');
const CONFIGFILE = path.join(__dirname, 'config.json');
fs.mkdirSync(DIR, { recursive: true });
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
  s = path.basename(s);
  s = s.replace(/[:*?"<>|]/g, '-');
  s = s.replace(/\s+/g, ' ').trim();
  if (!s || s === '.' || s === '..') s = 'arquivo';
  if (s.length > 120) { const e2 = path.extname(s).slice(0, 10); s = s.slice(0, 110) + e2; }
  return s;
}
function resolveInDir(raw) {
  const name = safeName(raw);
  const full = path.resolve(DIR, name);
  if (path.dirname(full) !== path.resolve(DIR)) return null;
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

// ---- listFiles with date organization + search ----
function listFiles(searchTerm) {
  const result = [];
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
        if (searchTerm && relName.toLowerCase().indexOf(searchTerm.toLowerCase()) === -1) return;
        result.push({ name: relName, size: st.size, mtime: st.mtimeMs, full: full });
      }
    });
  }
  walk(DIR, '');
  return result.sort(function (a, b) { return b.mtime - a.mtime; });
}

// ---- SSE (Server-Sent Events) ----
const sseClients = new Set();
function broadcast(event, data) {
  const msg = 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n';
  sseClients.forEach(function (res) {
    try { res.write(msg); } catch (e) { sseClients.delete(res); }
  });
}

// ---- handlers ----
function handleRecent(res, query) {
  const search = query.get('search') || '';
  const all = listFiles(search);
  const total = all.reduce(function (s, f) { return s + f.size; }, 0);
  const page = parseInt(query.get('page') || '1', 10) || 1;
  const perPage = parseInt(query.get('per_page') || '40', 10) || 40;
  const start = (page - 1) * perPage;
  const files = all.slice(start, start + perPage).map(function (f) {
    return { name: f.name, size: f.size, when: whenText(f.mtime), kind: kindFor(f.name), url: '/file/' + encodeURIComponent(f.name) };
  });
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ files: files, count: all.length, total: total, page: page, per_page: perPage, total_pages: Math.ceil(all.length / perPage), search: search }));
}

function handleMessages(req, res) {
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ messages: readMessages(40) }));
}

function handleMessagePost(req, res) {
  let body = '';
  req.on('data', function (c) { body += c; if (body.length > 200000) req.destroy(); });
  req.on('end', function () {
    let text = '';
    try { text = JSON.parse(body).text || ''; } catch (e) { text = body; }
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
  let name = safeName(hdr);
  if (name.indexOf('.') === -1) name = name + extFor(req.headers['content-type']);
  // organizacao por data: subpasta YYYY-MM
  const now = new Date();
  const subfolder = String(now.getFullYear()) + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const targetDir = path.join(DIR, subfolder);
  fs.mkdirSync(targetDir, { recursive: true });
  const final = tsParts() + '__' + name;
  const tmp = path.join(targetDir, '.part-' + Date.now());
  const ws = fs.createWriteStream(tmp);
  let size = 0;
  let dead = false;
  req.on('data', function (chunk) {
    size += chunk.length;
    if (size > MAX_FILE && !dead) { dead = true; req.destroy(); ws.destroy(); try { fs.unlinkSync(tmp); } catch (e) { } }
  });
  req.pipe(ws);
  ws.on('finish', function () {
    if (dead) return;
    try { fs.renameSync(tmp, path.join(targetDir, final)); } catch (e) { }
    const relName = subfolder + '/' + final;
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, name: relName, size: size }));
    console.log('recebido: ' + relName + ' (' + size + ' bytes)');
    broadcast('file', { name: relName, size: size, when: whenText(Date.now()), kind: kindFor(final) });
  });
  ws.on('error', function () {
    try { fs.unlinkSync(tmp); } catch (e) { }
    if (!res.headersSent) { res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false })); }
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
      headers['content-encoding'] = 'gzip';
      res.writeHead(200, headers);
      fs.createReadStream(r.full).pipe(zlib.createGzip()).pipe(res);
      return;
    }
  }
  res.writeHead(200, headers);
  fs.createReadStream(r.full).pipe(res);
}

function handleDelete(req, res, raw) {
  const r = resolveInDir(raw);
  if (!r) { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false })); return; }
  let ok = false;
  try { fs.unlinkSync(r.full); ok = true; } catch (e) { ok = false; }
  if (ok) { console.log('apagado: ' + r.name); broadcast('delete', { name: r.name }); }
  res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ ok: ok, name: r.name }));
}

function handleClear(req, res) {
  let removed = 0;
  listFiles('').forEach(function (f) {
    try { fs.unlinkSync(path.join(DIR, f.name)); removed++; } catch (e) { }
  });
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

const SW = `self.addEventListener('install', function(e) { e.waitUntil(caches.open('inbox-v2').then(function(cache) { return cache.addAll(['/']); })); }); self.addEventListener('fetch', function(e) { e.respondWith(caches.match(e.request).then(function(r) { return r || fetch(e.request); })); });`;

// ---- PIN check ----
function checkPin(req) {
  if (!PIN) return true;
  const provided = req.headers['x-pin'] || '';
  return provided === PIN;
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
  if (PIN && !checkPin(req) && u.pathname !== '/manifest.json' && u.pathname !== '/sw.js' && u.pathname !== '/api/version') {
    res.writeHead(401, { 'content-type': 'application/json' });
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
  if (req.method === 'GET' && (u.pathname === '/icon-192.png' || u.pathname === '/icon-512.png')) {
    const iconPath = path.join(__dirname, 'icone.ico');
    try {
      const data = fs.readFileSync(iconPath);
      res.writeHead(200, { 'content-type': 'image/x-icon' });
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

server.on('error', function (e) {
  console.log('erro no servidor: ' + e.message);
  process.exit(1);
});

setTimeout(seedProjectAgents, 1200);
setInterval(seedProjectAgents, 60000);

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
