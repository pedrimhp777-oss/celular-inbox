# Celular Inbox

Pasta e mini-servidor que o Pedro usa para mandar prints, fotos, arquivos e recados
do celular para este notebook, sem passar por WhatsApp/Drive/anexo de chat.

## O que tem aqui

- `arquivos/` - tudo que foi enviado do celular, separado por mes (`arquivos/2026-12/`).
  Imagens, videos, PDFs, o que for.
- `mensagens.log` - recados de texto, um JSON por linha: `{"id":<ms>,"when":"dd/mm hh:mm","text":"..."}`
- `thumbs/` - thumbnails das imagens (gerados sozinhos, pode apagar).
- `server.js` - o servidor Node (sem dependencias, porta 8099, escuta na rede local).
- `iniciar.bat` / `parar.bat` - liga e desliga o servidor.
- `config.json` - opcional, `{"pin":"1234"}`, liga a tela de PIN no celular.

## Como acessar do celular

http://192.168.3.12:8099 (mesma rede Wi-Fi; o IP e DHCP e pode mudar)

A pagina tem: caixa de recado, upload de arquivos, camera, lista com preview e botoes de apagar.

## App Android

Instale uma vez em `http://192.168.3.12:8099/android`. Depois disso, para atualizar
nao precisa ir ao GitHub: o botao da versao no canto de cima da pagina fica azul
(`atualizar p/ X.Y.Z`) quando o APK do notebook e mais novo, baixa e abre o instalador.

## Atualizar o servidor

```bash
npm start                 # normal
npm run build:apk         # recompila o APK (sobe a versao no package.json antes)
node tools/migrar-meses.mjs  # move arquivos antigos da raiz de arquivos/ pra AAAAMM/
```

## API (para agentes)

- `GET /api/recent` -> `{files:[{name,size,when,kind,url,thumb}],count,total,page,per_page,total_pages}`
  aceita `?search=`, `?type=image|video|pdf|audio|other`, `?date_from=`, `?date_to=`, `?page=`, `?per_page=`
- `GET /api/messages` -> `{messages:[{id,when,text}]}` (ultimos 40, mais novo primeiro)
- `GET /api/version` -> `{version,name}`
- `GET /file/<nome>` -> serve o arquivo (gzip quando e texto)
- `GET /thumb/<nome>` -> thumbnail de imagem
- `GET /ws` (WebSocket) ou `GET /api/events` (SSE) -> eventos `file`, `delete`, `clear`, `message`
- `POST /upload` -> corpo binario + header `x-filename` (URL-encoded)
- `DELETE /api/file?name=<nome>` -> apaga um arquivo
- `POST /api/clear` -> apaga TODOS os arquivos (destrutivo)
- `POST /api/messages` com JSON `{"text":"..."}` -> grava recado
- `DELETE /api/messages?id=<id>` -> apaga recado
- `POST /api/pin` com `{"pin":"..."}` -> devolve o cookie de sessao
- `GET /android` -> baixa o APK

## Como os agentes devem usar

- Para ver o que o Pedro mandou, liste `arquivos/` (mais recente primeiro) ou leia `mensagens.log`.
- Os nomes tem prefixo de data/hora: `AAAAMMDD-HHMMSS__nome-original.ext`. O nome original vem depois de `__`.
- A subpasta e o mes do envio (`2026-12/`). Arquivo antigo que ainda estiver na raiz continua funcionando.
- Nao apague arquivos de `arquivos/` sem o Pedro pedir. `POST /api/clear` e irreversivel.
- Se o servidor estiver fora, basta rodar `node server.js` na pasta (ou `iniciar.bat`).

## Limitacoes

- Sem senha por padrao: qualquer aparelho na rede local acessa. Da pra fechar com PIN no `config.json`.
- Nao e chat ao vivo: mensagens so ficam gravadas, o agente le quando for acionado.
- Nada sai para a nuvem; os arquivos ficam so neste disco ate alguem apagar.
