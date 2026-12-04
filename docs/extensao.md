# Extensão do Chrome (sessão 56)

Pergunta do PLANO: a extensão consegue controlar a página do YouTube, para praticar um vídeo cujo dono proíbe a incorporação?

**Resposta: sim.** A fala toca na própria página do YouTube e para no fim com a mesma precisão do vídeo do computador.

## Como foi medido

- Chromium 1254 do Playwright, com a extensão carregada sem compactação, em janela visível. O Chrome comum não aceita mais `--load-extension`.
- Vídeo `VKA8pnZ0Mic` (resumo da Premier League, Liverpool 2-1 Sunderland): o `yt-dlp` informa `playable_in_embed: false`, e tem legenda em inglês. Os resumos da Premier League foram os únicos com incorporação proibida numa busca por clipes de música, trailers, NFL, lutas e episódios.
- O typelead rodou com um banco de rascunho (`APPDATA` apontado para uma pasta temporária).
- O painel foi aberto como página comum da extensão (`painel.html?aba=ID`): o Playwright não clica no ícone da barra do Chrome. O código do painel é o mesmo; só o `chrome.sidePanel.open` não foi exercitado.

## Resultados

| Trecho | Velocidade | Parou em | Atraso |
| --- | --- | --- | --- |
| 5–7 s | 1 | 7,000 | 0 ms |
| 10–12 s | 1 | 12,002 | 2 ms |
| 10–12 s | 1,25 | 12,011 | 11 ms |
| 20–22 s | 1,25 | 22,005 | 5 ms |
| 30–32 s | 1 | 32,005 | 5 ms |
| 30–32 s | 1,5 | 32,005 | 5 ms |
| 35–37 s | 0,75 | 37,006 | 6 ms |
| 50–52 s | 0,75 | 52,005 | 5 ms |
| 50–52 s | 1,5 | 52,000 | 0 ms |

Pedir outra fala no meio de uma devolve "cancelada" para a primeira, e a segunda toca e para no fim (26,001 s para um fim em 26).

## O que apareceu no caminho

- **Dublagem automática.** Com o navegador em português, o YouTube escolheu sozinho a faixa "Português (BR)", dublada por IA, e não o inglês. O player tem `getAvailableAudioTracks` e `setAudioTrack` (não documentados), que só existem no mundo da página. Por isso `original.js` roda com `"world": "MAIN"` e, antes de cada fala, troca para a faixa original. Medido: de `Português (BR)` para `Inglês (US) original`. O id da faixa traz, em base64, `acont` = `original` ou `dubbed-auto`.
- **Anúncios.** O anúncio toca na mesma tag `<video>`. Pausá-lo ao abrir prendia a pessoa (anúncio pausado nunca acaba). Agora o anúncio toca até o fim e a fala espera, até 3 minutos. Um anúncio de 2 min 48 s apareceu; a mensagem pede para pular.
- **Fim do anúncio.** O YouTube troca a fonte da tag, e o `play()` em andamento falha com `AbortError`. A fala tenta uma segunda vez.
- **Play bloqueado.** Num perfil novo, o Chrome recusou o `play()` sem um clique na aba, e o anúncio ficaria parado para sempre. A mensagem agora pede um clique no vídeo.
- **Vídeo travando.** Neste Chromium, o vídeo parou de carregar depois do primeiro minuto, com ou sem a extensão (sem ela, `currentTime` ficou em 70,00 com o vídeo "tocando"). A fala espera, como no player incorporado com a rede lenta. Não foi visto no Chrome comum.
- **Iframe do programa no painel.** O painel é uma página da extensão e mostra `http://localhost:8765` num iframe. O Chrome não bloqueou nem pediu permissão.

## Ainda não provado

- O painel lateral aberto pelo ícone, no Chrome do Lucas.
- Gravar o som da aba pelo painel, para vídeos sem legenda. Fica escondido no painel; a legenda por arquivo funciona.
- As preferências (modo, velocidade) guardadas no `localStorage` do iframe podem ficar separadas das da aba normal.
