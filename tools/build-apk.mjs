// Compila o APK do Celular Inbox sem Gradle e sem Android Studio.
//   node tools/build-apk.mjs
// Usa as ferramentas do SDK em .deepai-code/projects/sei-la/build/sdk

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const BUILD = path.join(ROOT, 'build');
const SDK = 'C:/Users/pedro/.deepai-code/projects/sei-la/build/sdk';
const OUT = path.join(BUILD, 'apk');
const APP = path.join(ROOT, 'app-android');

const TARGET = 35;
const MIN = 21;

const BT = path.join(SDK, 'android-15');
const ANDROID_JAR = path.join(SDK, 'android-35', 'android.jar');
const AAPT2 = path.join(BT, 'aapt2.exe');
const D8 = path.join(BT, 'd8.bat');
const ZIPALIGN = path.join(BT, 'zipalign.exe');
const APKSIGNER = path.join(BT, 'apksigner.bat');
const JAVAC = 'C:/Program Files/Eclipse Adoptium/jdk-21.0.13.9-hotspot/bin/javac.exe';
const KEYTOOL = 'C:/Program Files/Eclipse Adoptium/jdk-21.0.13.9-hotspot/bin/keytool.exe';

for (const f of [AAPT2, D8, ZIPALIGN, APKSIGNER, ANDROID_JAR, JAVAC, KEYTOOL]) {
  if (!fs.existsSync(f)) throw new Error('faltou ' + f);
}

// os icones sao gerados por codigo: refaz antes de empacotar
execFileSync(process.execPath, [path.join(HERE, 'icon.mjs')], { stdio: 'inherit' });

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const [maj, min, pat] = pkg.version.split('.').map(Number);
const VERSION_CODE = maj * 10000 + min * 100 + (pat || 0);

const step = m => console.log(`\n  >> ${m}`);
const run = (cmd, args, opts = {}) => {
  if (/\.(bat|cmd)$/i.test(cmd)) {
    execFileSync('cmd.exe', ['/c', cmd, ...args], { stdio: 'inherit', ...opts });
  } else {
    execFileSync(cmd, args, { stdio: 'inherit', ...opts });
  }
};

// ---------------------------------------------------------------- limpeza
step('Preparando');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'classes'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'dex'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'gen'), { recursive: true });

const KEYS = path.join(ROOT, 'data');
fs.mkdirSync(KEYS, { recursive: true });
const KS = path.join(KEYS, 'android.keystore');
const SENHA = 'celularinbox';

// ---------------------------------------------------------------- recursos
step('Recursos (aapt2)');
run(AAPT2, ['compile', '--dir', path.join(APP, 'res'), '-o', path.join(OUT, 'res.zip')]);

const apkSemDex = path.join(OUT, 'base.apk');
run(AAPT2, [
  'link', '-o', apkSemDex,
  '-I', ANDROID_JAR,
  '--manifest', path.join(APP, 'AndroidManifest.xml'),
  '--min-sdk-version', String(MIN),
  '--target-sdk-version', String(TARGET),
  '--version-code', String(VERSION_CODE),
  '--version-name', pkg.version,
  '--java', path.join(OUT, 'gen'),
  path.join(OUT, 'res.zip'),
]);

// ---------------------------------------------------------------- java
step('Java (javac)');
const fontes = [];
(function varrer(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) varrer(p);
    else if (f.endsWith('.java')) fontes.push(p);
  }
})(path.join(APP, 'java'));
for (const f of fs.readdirSync(path.join(OUT, 'gen'), { recursive: true })) {
  if (String(f).endsWith('.java')) fontes.push(path.join(OUT, 'gen', String(f)));
}
run(JAVAC, [
  '--release', '8',
  '-nowarn',
  '-classpath', ANDROID_JAR,
  '-d', path.join(OUT, 'classes'),
  ...fontes,
]);

// ---------------------------------------------------------------- dex
step('Dex (d8)');
const classes = [];
(function varrer(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) varrer(p);
    else if (f.endsWith('.class')) classes.push(p);
  }
})(path.join(OUT, 'classes'));
run(D8, ['--release', '--lib', ANDROID_JAR, '--min-api', String(MIN), '--output', path.join(OUT, 'dex'), ...classes]);

// ---------------------------------------------------------------- empacota
step('Empacotando');
const dex = path.join(OUT, 'dex', 'classes.dex');
if (!fs.existsSync(dex)) throw new Error('d8 nao gerou classes.dex');
run('powershell', ['-NoProfile', '-Command', `
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $z = [System.IO.Compression.ZipFile]::Open('${apkSemDex.replace(/\\/g, '\\\\')}', 'Update')
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, '${dex.replace(/\\/g, '\\\\')}', 'classes.dex') | Out-Null
  $z.Dispose()
`]);

const alinhado = path.join(OUT, 'aligned.apk');
run(ZIPALIGN, ['-f', '-p', '4', apkSemDex, alinhado]);

// ---------------------------------------------------------------- assina
step('Assinando');
if (!fs.existsSync(KS)) {
  console.log('     gerando chave de assinatura (uma vez, fica em data/)');
  run(KEYTOOL, [
    '-genkeypair', '-keystore', KS, '-alias', 'celularinbox',
    '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
    '-storepass', SENHA, '-keypass', SENHA,
    '-dname', 'CN=CelularInbox, O=CelularInbox, C=BR',
  ]);
}

const apkFinal = path.join(OUT, 'celularinbox.apk');
run(APKSIGNER, [
  'sign', '--ks', KS, '--ks-key-alias', 'celularinbox',
  '--ks-pass', 'pass:' + SENHA, '--key-pass', 'pass:' + SENHA,
  '--out', apkFinal, alinhado,
]);
run(APKSIGNER, ['verify', '--print-certs', apkFinal]);

// ---------------------------------------------------------------- distribui
step('Publicando o APK');
for (const destino of [path.join(ROOT, 'android'), path.join(ROOT, 'dist')]) {
  fs.mkdirSync(destino, { recursive: true });
}
fs.copyFileSync(apkFinal, path.join(ROOT, 'android', 'celularinbox.apk'));
fs.copyFileSync(apkFinal, path.join(ROOT, 'dist', `CelularInbox-${pkg.version}.apk`));

const mb = fs.statSync(apkFinal).size / 1024 / 1024;
console.log(`\n  APK pronto: ${mb.toFixed(2)} MB  (versionCode ${VERSION_CODE})`);
console.log(`     android/celularinbox.apk   -> servido em http://<ip>:8099/android`);
console.log(`     dist/CelularInbox-${pkg.version}.apk`);
