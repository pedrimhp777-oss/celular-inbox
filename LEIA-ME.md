# Celular Inbox

Pasta e mini-servidor que o Pedro usa para mandar prints, fotos, arquivos e recados
do celular para este notebook, sem passar por WhatsApp/Drive/anexo de chat.

## O que tem aqui

- `arquivos/` - tudo que foi enviado do celular. Imagens, videos, PDFs, o que for.
- `mensagens.log` - recados de texto, um JSON por linha: `{"id":<ms>,"when":"dd/mm hh:mm","text":"..."}`
- `server.js` - o servidor Node (sem dependencias, porta 8099, escuta na rede local).
- `iniciar.bat` / `parar.bat` - liga e desliga o servidor.

## Como acessar do celular

http://192.168.3.12:8099 (mesma rede Wi-Fi; o IP e DHCP e pode mudar)

A pagina tem: caixa de recado, upload de arquivos, camera, lista com preview e botoes de apagar.

## API (para agentes)

- `GET /api/recent` -> `{files:[{name,size,when,kind,url}],count,total}`
- `GET /api/messages` -> `{messages:[{id,when,text}]}` (ultimos 40, mais novo primeiro)
- `GET /file/<nome>` -> serve o arquivo
- `POST /upload` -> corpo binario + header `x-filename` (URL-encoded)
- `DELETE /api/file?name=<nome>` -> apaga um arquivo
- `POST /api/clear` -> apaga TODOS os arquivos (destrutivo)
- `POST /api/messages` com JSON `{"text":"..."}` -> grava recado
- `DELETE /api/messages?id=<id>` -> apaga recado

## Como os agentes devem usar

- Para ver o que o Pedro mandou, liste `arquivos/` (mais recente primeiro) ou leia `mensagens.log`.
- Os nomes tem prefixo de data/hora: `AAAAMMDD-HHMMSS__nome-original.ext`. O nome original vem depois de `__`.
- Nao apague arquivos de `arquivos/` sem o Pedro pedir. `POST /api/clear` e irreversivel.
- Se o servidor estiver fora, basta rodar `node server.js` na pasta (ou `iniciar.bat`).

## Limitacoes

- Sem senha: qualquer aparelho na rede local acessa. Escolha consciente do Pedro (rede isolada).
- Nao e chat ao vivo: mensagens so ficam gravadas, o agente le quando for acionado.
- Nada sai para a nuvem; os arquivos ficam so neste disco ate alguem apagar.
