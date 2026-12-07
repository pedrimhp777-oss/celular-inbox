# Celular Inbox 📱

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Android-lightgrey.svg)]()

**Manda arquivo, foto, print e recado do celular pro notebook pela Wi-Fi de casa.** Sem nuvem, sem conta, sem WhatsApp/Drive: tudo fica na sua máquina.

## ✨ O que faz

- 📤 **Envio de arquivos** do celular (foto, print, PDF, qualquer coisa)
- 💬 **Recados de texto** (lembrete, trecho de código, anotação)
- 📲 **PWA**: dá pra instalar na tela inicial pelo Chrome
- 📱 **App Android nativo** (APK) com atualização de dentro do app
- ⚡ **Tempo real** por WebSocket (SSE de reserva e polling se os dois caírem)
- 🔍 **Busca** por nome, filtro por tipo e paginação
- 🗜️ **Gzip** nas respostas de texto
- 🔒 **PIN opcional** com tela de entrada no celular
- 🌐 **CORS** liberado pra frontends separados
- 📁 **50 MB** por arquivo, **300 MB** no total da pasta
- 🖼️ **Thumbnails** de imagem gerados com `ffmpeg` (fora da linha do upload)

## 🚀 Começando

Precisa de **Node.js 18+** e o celular na **mesma rede Wi-Fi** do PC.

```bash
git clone https://github.com/pedrimhp777-oss/celular-inbox.git
cd celular-inbox

npm start          # ou: node server.js
# atalho no Windows: iniciar.bat (parar.bat fecha)
```

O servidor imprime o endereço:
```
no celular: http://192.168.x.x:8099
pasta: C:\Users\...\celular-inbox\arquivos
Versao: 1.2.0
```

Aí é só abrir `http://<ip-do-pc>:8099` no navegador do celular.

### Instalar como PWA

1. Abre a URL no Chrome do celular.
2. Menu → **"Adicionar à tela inicial"**.
3. O ícone abre em tela cheia, sem barra do navegador.

### Instalar o app Android (APK)

1. No celular, abre `http://<ip-do-pc>:8099/android`.
2. Baixa o APK (~134 KB).
3. Instala (libera "fontes desconhecidas" se o Android pedir).
4. Depois disso, **atualizar é pelo próprio app**: o botão da versão no canto superior direito mostra `atualizar p/ X.Y.Z` quando o notebook tem versão nova, baixa e abre o instalador.

## 📋 Uso

### Celular → PC

- **Arquivos:** "Escolher arquivos", "Tirar foto agora", arrastar ou colar (Ctrl+V no PC).
- **Recados:** escreve e toca em "Enviar recado" (Ctrl+Enter também manda).
- Recado grande aparece recolhido na lista, com "mostrar tudo".

### PC → celular

- Arquivos caem em `arquivos/AAAAMM/` com prefixo de data e hora:
  `arquivos/2026-12/20261207-125847__print.png`
- Recados ficam em `mensagens.log`, um JSON por linha.
- `http://localhost:8099` no PC abre a mesma interface pra ver e apagar.

### Integração com agentes de IA

O servidor injeta um bloco `<!-- celular-inbox -->` no `AGENTS.md` de cada
projeto em `~/.deepai-code/projects/*` (a cada 5 minutos), dizendo onde estão os
arquivos e os recados. Falar "olha o que eu mandei pelo celular" já basta.

## 🔧 Configuração

### PIN (opcional)

Cria `config.json` na raiz:

```json
{ "pin": "1234" }
```

Com o arquivo, tudo (menos manifest, sw, ícones, `/api/version` e `/api/events`)
pede o PIN. No celular aparece a tela **"PIN do inbox"**: digita uma vez e a
página guarda um cookie por 30 dias. Sem o arquivo, PIN fica desligado.

### Porta

A porta é fixa em `8099` (`PORT` no topo do `server.js`). `parar.bat` mata o que
estiver ouvindo nela.

## 📡 API

| Rota | Método | O que faz |
|---|---|---|
| `/` | GET | Interface web (PWA) |
| `/manifest.json` | GET | Manifest do PWA |
| `/sw.js` | GET | Service worker |
| `/api/version` | GET | Versão do servidor |
| `/api/recent` | GET | Lista arquivos (`?search=`, `?type=`, `?date_from=`, `?date_to=`, `?page=`, `?per_page=`) |
| `/api/messages` | GET | Últimos 40 recados |
| `/api/messages` | POST | Novo recado `{"text":"..."}` |
| `/api/messages?id=X` | DELETE | Apaga um recado |
| `/api/events` | GET (SSE) | Tempo real (reserva do WebSocket) |
| `/ws` | WebSocket | Tempo real (principal) |
| `/api/pin` | POST | Troca o PIN pelo cookie de sessão |
| `/file/<nome>` | GET | Baixa o arquivo (gzip quando é texto) |
| `/thumb/<nome>` | GET | Thumbnail de imagem |
| `/upload` | POST | Envia arquivo (header `x-filename`, corpo = bytes) |
| `/api/file?name=X` | DELETE | Apaga um arquivo |
| `/api/clear` | POST | Apaga todos os arquivos |
| `/android` | GET | Baixa o APK |

## 🏗️ Compilar o APK

Precisa de Node.js, JDK e Android SDK build-tools (`aapt2`, `d8`, `zipalign`,
`apksigner`). Os caminhos ficam no topo de `tools/build-apk.mjs`.

```bash
npm run build:apk
npm run build:icon   # só os ícones (também roda dentro do build)
```

Saída:

```
android/celularinbox.apk                      # servido em /android
dist/CelularInbox-<versao>.apk                # pra guardar/distribuir
```

O `versionCode` sai da versão do `package.json` (`maj*10000 + min*100 + pat`) —
**é ele que o Android usa pra aceitar a atualização**, então sobe a versão antes
de compilar. A chave de assinatura fica em `data/android.keystore` (ignorada pelo
Git): sem ela, o APK novo não instala por cima do antigo.

## 📁 Estrutura

```
celular-inbox/
├── server.js              # servidor HTTP + WebSocket (8099)
├── index.html             # interface (PWA, sem framework)
├── icon-192.png           # ícone do PWA (gerado)
├── icon-512.png
├── iniciar.bat            # sobe o servidor
├── parar.bat              # mata o que estiver na 8099
├── package.json
├── README.md              # este arquivo
├── LEIA-ME.md             # guia curto em pt-BR (uso do dia a dia)
├── app-android/
│   ├── AndroidManifest.xml
│   ├── java/com/celularinbox/MainActivity.java
│   └── res/               # mipmaps do ícone + strings
├── tools/
│   ├── build-apk.mjs      # compila e assina o APK
│   ├── icon.mjs           # desenha os ícones (sem imagem de entrada)
│   ├── png.mjs            # escritor de PNG usado pelo icon.mjs
│   └── migrar-meses.mjs   # move arquivos antigos da raiz pra AAAAMM/
├── android/               # APK compilado (ignorado)
├── dist/                  # APK por versão (ignorado)
├── build/                 # lixo do build (ignorado)
├── data/                  # keystore do APK (ignorado)
├── thumbs/                # thumbnails gerados (ignorado)
├── arquivos/              # arquivos recebidos, por mês (ignorado)
└── mensagens.log          # recados, um JSON por linha (ignorado)
```

## 🔒 Segurança

- **Sem nuvem**: nada sai da sua rede.
- **Rede local**: o servidor escuta em `0.0.0.0:8099`.
- **Sem conta** por padrão; PIN opcional cobre tudo com cookie de sessão.
- **Sem telemetria**.

## 📋 Requisitos

- **Windows 10/11** pra rodar o servidor (Node é cross-platform, mas só testei aqui)
- **Node.js 18+** e `ffmpeg` no PATH pros thumbnails (sem ele, a lista só não mostra a prévia)
- **Android 5.0+** pro app nativo

## 📄 Licença

MIT — veja [LICENSE](LICENSE).

---

Feito por [pedrimhp777-oss](https://github.com/pedrimhp777-oss)
