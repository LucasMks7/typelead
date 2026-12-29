# typelead

[![Testes](https://github.com/LucasMks7/typelead/actions/workflows/testes.yml/badge.svg)](https://github.com/LucasMks7/typelead/actions/workflows/testes.yml)

Treino de inglês com vídeos: ouvir uma fala por vez, digitar o que entendeu e rever os erros. Roda no próprio PC, sem conta e sem assinatura.

> **Status:** em desenvolvimento. Já dá para praticar um vídeo, uma fala por vez, saber por que errou, revisar as palavras erradas e levá-las para o Anki. O plano completo está em [PLANO.md](PLANO.md).

> **Uso pessoal:** os Termos de Serviço do YouTube restringem downloads e o acesso automatizado. O vídeo toca no player oficial do YouTube e não é baixado. Este projeto não tem ligação com o YouTube.

## Rodar

Precisa de Python 3.11 ou mais novo.

```text
python -m pip install -e ".[dev]"        # no processador
python -m pip install -e ".[dev,gpu]"    # com placa da NVIDIA: mais 2 GB
typelead
```

A primeira transcrição baixa o modelo: 1,5 GB com placa da NVIDIA ou 500 MB sem. A primeira tradução baixa outro, de 236 MB.

O programa abre a página no navegador: http://localhost:8765. Deixe a janela do terminal aberta enquanto pratica. Se ela for fechada, a página avisa e espera; quando o programa volta, ela se reconecta e salva o que faltou. Se a aba for fechada antes disso, o que faltou fica guardado no navegador e é salvo na próxima vez que o typelead for aberto nele. O servidor só atende este computador e, se você quiser, o seu celular. Para usar outra porta, `typelead --porta 9000`; para não abrir o navegador, `--sem-navegador`.

## Como usar

1. Cole o link e aperte Enter. Se o vídeo tem legenda em inglês, a prática começa.
2. Sem legenda, escolha **Transcrever pelo som**: o vídeo toca inteiro, e o programa ouve a aba. Na janela do Chrome, escolha a própria aba e deixe o som marcado. Também dá para abrir um arquivo SRT ou VTT.
3. Ouça a fala, digite o que entendeu e aperte Enter. O certo fica verde, e o errado, riscado. Conserte e aperte Enter de novo, ou aperte Enter sem mudar nada para ver a resposta. O botão **Conferir** faz o mesmo que o Enter.

| Modo | O que aparece |
| --- | --- |
| Tudo oculto | Uma linha por palavra, com um ponto por letra; cada letra digitada toma o lugar de um ponto |
| Lacunas | Igual, com metade das palavras já à mostra; as que você erra e as da faixa escolhida somem mais |
| Texto livre | Um campo vazio, sem saber o tamanho das palavras |

| Tecla | O que faz |
| --- | --- |
| espaço | próxima palavra, com palavras escondidas |
| Enter | corrigir; depois, ver a resposta ou seguir. Com o campo vazio, ouvir |
| Ctrl+espaço | ouvir a fala de novo |
| ↓ e ↑ | próxima e anterior |
| Ctrl+Enter | mostrar ou esconder o texto |
| Ctrl+I | mostrar ou esconder a tradução |
| Ctrl+↓ e Ctrl+↑ | mais devagar e mais rápido |

Com palavras escondidas, o espaço passa para a próxima e o Backspace, em uma palavra vazia, volta à anterior. Também dá para clicar em uma palavra. A pontuação e o apóstrofo já estão à mostra e não precisam ser digitados; algarismos aparecem como `#`.

Em **Entre as falas**, **Mostrar** toca também a cena sem fala antes da próxima, para não perder o contexto; **Ouvir de novo** toca só a fala. Se o texto de uma fala não é o que se ouve, **Legenda errada** a tira da conta e do banco de palavras.

### Vídeo do computador

Na tela inicial, **Vídeo do computador** abre um arquivo seu (MP4 com H.264 e AAC, ou WebM; MKV toca se o Chrome entender os codecs). O vídeo toca direto do disco, na própria página, e não é copiado. Sem legenda, **Transcrever pelo som** manda o arquivo ao Whisper, neste computador, sem precisar tocar o vídeo inteiro; a cópia usada é apagada depois. Também dá para abrir um SRT ou VTT.

O vídeo é reconhecido pelo conteúdo, não pelo nome. O navegador não guarda o caminho do arquivo, então, para continuar, escolha o arquivo de novo (o cartão em **Continuar** abre a escolha). As palavras erradas nesses vídeos entram em **Suas palavras** e no Anki, mas ainda não na **Revisão**, que só toca vídeos do YouTube.

Em **Corrigir**, dá para escolher **enquanto digito**. Com palavras escondidas, a correção é letra por letra; no texto livre, cada palavra é corrigida ao apertar espaço, sem revelar a resposta.

### Vídeo que só toca no YouTube

Alguns donos proíbem que o vídeo toque fora do site do YouTube. Para esses, há a extensão do Chrome, na pasta `extensao/`: a prática aparece no painel lateral, ao lado do vídeo, que toca na própria página do YouTube.

1. Em `chrome://extensions`, ligue o **Modo do desenvolvedor** e clique em **Carregar sem compactação**. Escolha a pasta `extensao`.
2. Com o typelead aberto, abra o vídeo no YouTube e clique no ícone do typelead (no quebra-cabeça da barra).

O painel acompanha o vídeo da aba. Se o YouTube tocar uma dublagem automática, a extensão troca para o áudio original antes de cada fala. Anúncios tocam primeiro, e a fala espera. Pelo painel ainda não dá para transcrever pelo som: para vídeos sem legenda, use um arquivo de legenda. As medidas estão em [docs/extensao.md](docs/extensao.md).

### No celular

O celular abre o typelead do seu computador, com o mesmo progresso, por uma rede privada do [Tailscale](https://tailscale.com/) (grátis para uso pessoal). O computador precisa estar ligado, com o typelead aberto. Toque na fala para abrir o teclado; tocar em **Ouvir** ou **Conferir** o deixa como está. Com o teclado aberto, a tela mostra só o vídeo, a fala e os botões do momento; modo, velocidade e o resto ficam no botão **Opções**, com o teclado fechado.

1. Instale o Tailscale no computador e no celular e entre com a mesma conta nos dois.
2. Na página **DNS** do painel do Tailscale, ligue o **MagicDNS** e o **HTTPS Certificates**. O nome do computador entra em uma lista pública de certificados: se ele tiver o seu nome, troque antes. A lista não dá acesso a nada.
3. No computador, rode `tailscale serve --bg 8765`. Ele mostra um endereço parecido com `https://computador.tail1234.ts.net` e continua valendo depois de reiniciar.
4. Feche o typelead e abra com esse endereço, uma vez só: `typelead --celular https://computador.tail1234.ts.net`. Fica salvo; `typelead --sem-celular` desliga.
5. Abra o endereço no Chrome do celular, com o Tailscale ligado.
6. Para abrir como um app, sem a barra de endereço: menu **⋮** do Chrome, **Adicionar à tela inicial**.

Instalado assim, o typelead também entra no menu **Compartilhar** do Android. Um link do YouTube abre a prática. Uma palavra selecionada em outro aplicativo vai para o caderno, já preenchida; de uma frase inteira, você diz qual é a palavra. Nada é guardado antes de tocar em **Guardar**. Se o typelead foi instalado antes de ter essa função, remova da tela inicial e adicione de novo.

O typelead não tem login: quem entra é quem está na sua rede do Tailscale. Por isso ele só aceita esse nome e recusa o que vem do Funnel, o recurso que abriria o computador à internet. Se o contato cair no meio da prática, a página avisa, espera e salva o que faltou, desde que continue aberta.

### Para manter o ritmo

O topo mostra quantas falas você acertou hoje, sem ver o texto, e a meta de 20. A partir de duas, aparece a sequência de falas certas de primeira. A página inicial mostra a semana, os dias seguidos e os últimos vídeos. Os sons podem ser desligados no topo. Se o sistema pede menos movimento, não há animação.

### Por que errei

Resolvida a fala, cada palavra errada mostra o motivo provável:

| Motivo | Quando |
| --- | --- |
| Digitação | Uma letra trocada, a mais, a menos ou invertida, em palavra que você já acertou antes ou consertou sem ouvir de novo; ou só letras invertidas |
| Escuta | Acertou depois de ouvir de novo ou mais devagar; ou errou uma palavra que já tinha acertado |
| Vocabulário | Viu a resposta depois de ouvir devagar ou de ler a tradução, e nunca tinha acertado a palavra |
| Som igual | Trocou por outra de som igual ou quase, como *their* e *there* |
| Não sei dizer | Os sinais não bastam |

Se não foi isso, escolha outro motivo na lista; a sua escolha fica salva.

### Suas palavras

A página **Suas palavras** lista o que você errou, com a fala de onde veio. Uma palavra fica como *errando* até ser acertada sem ajuda, *aprendendo* no primeiro acerto e *acertando* no segundo seguido. **Já sei** tira a palavra do estudo.

Digitação não entra na lista. O que você deixou em branco e consertou sem ouvir de novo também não, nem uma palavra muito comum deixada em branco. No modo Lacunas, escolha se quer esconder mais palavras comuns, de uso médio ou raras: nada é certo, só mais provável.

### Caderno

O que você encontra em inglês em qualquer lugar e quer aprender. Escreva a palavra ou expressão e, se quiser, o significado e a frase em que apareceu. Para guardar várias de uma vez, escreva uma por linha; o significado pode ir junto: `kettle = chaleira`.

Praticando, toque em uma palavra da fala que já esteja à vista e em **Guardar**: a fala vai junto, como exemplo. Para uma expressão, como "gave up on", toque na primeira e na última palavra. Em uma palavra ainda escondida, o toque só leva o cursor até ela.

"Give up!" e "give up" contam como a mesma. Guardar de novo não repete: o significado e a frase novos se somam aos que já estavam. **Arquivar** tira a palavra do estudo sem apagá-la. A revisão do caderno ainda não foi feita.

### Revisão

A palavra errada volta a partir do dia seguinte, no trecho de vídeo em que você a errou, com o resto da fala à mostra. Palavras do mesmo trecho vêm juntas, para uma não entregar a outra. Uma letra errada ganha uma segunda chance.

| Como foi | Quando volta |
| --- | --- |
| Errou ou clicou em **Não sei** | No dia seguinte |
| Acertou ouvindo mais de 3 vezes, devagar ou na segunda chance | Um intervalo curto |
| Acertou | Um intervalo maior a cada vez |

Os intervalos são do algoritmo [FSRS](https://github.com/open-spaced-repetition/py-fsrs). Cada sessão traz cerca de 20 palavras, começando pelas mais atrasadas. Errar a palavra de novo na prática a traz de volta antes. Trecho acertado na revisão conta na meta do dia.

### Levar para o Anki

Em **Suas palavras**, **Exportar para o Anki** baixa um arquivo com as palavras em estudo. No Anki: **Arquivo**, **Importar**, e escolha um tipo de nota com frente e verso. Cada cartão traz a fala com a lacuna e um link para ouvir o trecho no YouTube; o som não vai no arquivo. Importar de novo atualiza os cartões em vez de duplicar.

### O que fica salvo

As falas de cada vídeo, o ponto em que você parou e cada tentativa, com o que foi digitado, quantas vezes ouviu e em que velocidade. Fica tudo em um arquivo SQLite, só neste computador: `%APPDATA%\typelead\typelead.db` no Windows e `~/.local/share/typelead/typelead.db` no Linux. O som e o vídeo não são guardados. Um vídeo salvo abre sem consultar a legenda de novo; o player continua precisando da internet.

### O que conta como certo

Maiúscula, pontuação e acento não contam em nenhum modo. Com palavras escondidas, vale a forma da legenda. No texto livre:

- `don't`, `do not` e `dont` valem o mesmo, assim como `gonna` e `going to`. A exceção é quando o apóstrofo muda a palavra e o som: `were` não vale por `we're`.
- Números de 0 a 100 valem em algarismo ou por extenso. Acima disso, e em anos e ordinais (`1999`, `19th`), só vale a forma da legenda.
- `well-known` vale `well known`, e `sooooo` vale `so`.
- Grafias diferentes, como `colour` e `color`, contam como erro.

Quando a legenda escreve algo diferente do que se ouve, **Legenda errada** abre o texto da fala para corrigir: a fala continua na conta com o texto novo, a tradução é refeita, as palavras anuladas vão junto, e o que foi tentado com o texto errado sai de Suas palavras e da Revisão (a fala já feita continua feita). Sem jeito de corrigir, o mesmo lugar tira a fala da conta. Quando só uma palavra não serve para treinar, como um "Ooooh" cantado, ligue **Ajustar palavras** e clique nela, mesmo escondida: **Anular** a deixa à mostra, sem precisar ser digitada, e a tira de Suas palavras e da Revisão, junto com as tentativas antigas. No mesmo modo, **Mostrar** e **Esconder** trocam uma lacuna por outra sem sortear de novo nem apagar o que foi digitado; essas duas valem só para a tentativa, e mostrar antes de acertar conta como ajuda. No texto livre, as palavras podem ser anuladas depois de corrigir ou de mostrar o texto. Anular uma palavra numa fala marcada como legenda errada devolve a fala à conta, e uma tentativa que só errou palavras anuladas depois passa a contar como acerto, na fita de progresso e na meta do dia.

Vídeos cujo dono não permite incorporação tocam pela extensão do Chrome. A página de validação do player e do som fica em `/validacao.html`.

## Links aceitos

| Tipo | Exemplo |
| --- | --- |
| Vídeo, inclusive dentro de playlist ou mix | `youtube.com/watch?v=ID&list=...` |
| Link curto | `youtu.be/ID?si=...` |
| Shorts | `youtube.com/shorts/ID` |
| Live e live gravada | `youtube.com/live/ID` |
| Player incorporado, atual e antigo | `youtube.com/embed/ID`, `youtube.com/v/ID` |
| YouTube Music, Kids e versão de celular | `music.youtube.com/watch?v=ID` |
| Link dentro de outro | resultado do Google, aviso de cookies, `attribution_link` |

O tempo inicial vale como `t=90`, `t=1m30s`, `start=90` ou `#t=90`. Canal, playlist, busca e clipe não levam a um vídeo só, e o programa explica o que fazer. O link reconhecido ainda pode ser de um vídeo que não existe ou não pode ser tocado.

## Testes

```text
python -m pytest
node --test "tests/*.test.mjs"
```

Os testes em JavaScript precisam do Node 22 ou mais novo e não instalam nada.

## Como está organizado

| Parte | O que faz |
| --- | --- |
| `src/typelead/servidor.py` | Servidor local: a interface e a API, e quem pode entrar |
| `src/typelead/caderno.py` | O caderno: quando duas palavras são a mesma e como somar o que já estava anotado |
| `src/typelead/compartilhado.py` | O que chega pelo menu Compartilhar do Android: um vídeo ou algo para o caderno |
| `src/typelead/celular.py` | O nome deste computador no Tailscale, por onde o celular entra |
| `src/typelead/banco.py` | Guarda vídeos, falas e tentativas no SQLite |
| `src/typelead/diagnostico.py` | Por que cada palavra foi errada |
| `src/typelead/palavras.py` | Como vai cada palavra e a chance de ela ser escondida |
| `src/typelead/revisao.py` | Quando cada palavra volta |
| `src/typelead/anki.py` | O arquivo que o Anki importa |
| `src/typelead/links.py` | Reconhece os links do YouTube e o segundo inicial |
| `src/typelead/youtube.py` | Consulta o vídeo e escolhe a legenda, sem baixar o vídeo |
| `src/typelead/legendas.py` | Lê SRT, VTT e o formato do YouTube |
| `src/typelead/alinhamento.py` | Junta o texto do autor com os tempos da legenda automática |
| `src/typelead/divisao.py` | Divide o que foi falado em trechos bons de praticar |
| `src/typelead/transcricao.py` | Transcreve o som gravado, com o tempo de cada palavra |
| `src/typelead/traducao.py` | Traduz uma fala, neste computador |
| `src/typelead/transcricoes.py` | Fila de transcrições em segundo plano |
| `src/typelead/web/js/api.js`, `fechado.js` | Os pedidos ao servidor e o que fazer quando ele está fechado |
| `src/typelead/web/js/gravador.js` | Grava o som da aba |
| `src/typelead/web/js/player.js` | Conversa com o player do YouTube e toca um trecho exato |
| `src/typelead/web/js/video.js` | Toca uma fala numa tag `<video>`: a do vídeo do computador e a da página do YouTube |
| `src/typelead/web/js/arquivo.js` | O vídeo do computador e o identificador pelo conteúdo |
| `src/typelead/web/js/extensao.js` | O player da prática no painel: pede à extensão que toque a fala no YouTube |
| `extensao/` | A extensão do Chrome: o painel (`painel.js`), quem toca na página (`tocador.js`, com cópias de `video.js` e `medidas.js`) e a troca para o áudio original (`original.js`) |
| `src/typelead/web/js/medidas.js` | Contas puras, testadas fora do navegador |
| `src/typelead/web/js/app.js` | A tela de prática |
| `src/typelead/web/js/inicio.js`, `desenho.js`, `sons.js` | A página inicial, as palavras na tela e os sons de acerto e erro |
| `src/typelead/web/js/cartao.js`, `revisao.js` | Um trecho em revisão e a página de revisão |
| `src/typelead/web/js/caderno.js`, `anotacoes.js` | A página do caderno, a leitura do que foi escrito nela e a escolha de um trecho da fala |
| `src/typelead/web/js/campo.js` | O campo em que se digita, na prática e na revisão, com o teclado do computador ou do celular |
| `src/typelead/web/js/opcoes.js` | Na tela estreita, leva as opções para uma folha; no computador, ficam à vista |
| `src/typelead/web/js/fila.js`, `salvar.js` | O que falta salvar: guardado no aparelho, repetido até o programa responder, sem valer duas vezes |
| `src/typelead/web/js/toque.js` | O dedo no lugar do mouse: os botões e as palavras não abrem nem fecham o teclado sem querer |
| `src/typelead/web/js/palavras.js` | A página das palavras erradas |
| `src/typelead/web/js/correcao.js` | Compara o digitado com a fala, palavra por palavra |
| `src/typelead/web/js/lacunas.js` | As palavras escondidas: a escolha, os pontos e a correção por letra |
| `src/typelead/web/js/ditado.js`, `pratica.js`, `atalhos.js` | O estado do ditado, o da prática e os atalhos, testados fora do navegador |
| `src/typelead/web/js/validacao.js` | Página de validação |
| [docs/player.md](docs/player.md) | O que foi medido no player e as decisões |
| [docs/legendas.md](docs/legendas.md) | O que foi medido na busca de legendas |
| [docs/transcricao.md](docs/transcricao.md) | O que foi medido na transcrição |
| [docs/divisao.md](docs/divisao.md) | O que foi medido na divisão das falas |
| [docs/traducao.md](docs/traducao.md) | O que foi medido na tradução |
| [docs/extensao.md](docs/extensao.md) | O que foi medido na extensão do Chrome |

## Licença

[MIT](LICENSE). As fontes Red Hat Text e Red Hat Mono, em `src/typelead/web/fontes`, têm licença [SIL OFL 1.1](src/typelead/web/fontes/red-hat-mono-LICENSE.txt). A tradução usa o modelo [opus-mt-tc-big-en-pt](https://huggingface.co/Helsinki-NLP/opus-mt-tc-big-en-pt), da Universidade de Helsinque, sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), convertido para o CTranslate2. A frequência das palavras vem da biblioteca [wordfreq](https://github.com/rspeer/wordfreq), de Robyn Speer (Apache 2.0, dados [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), que reúne, entre outras fontes, as listas SUBTLEX, de Marc Brysbaert e outros, disponíveis gratuitamente, o OpenSubtitles (http://www.opensubtitles.org) e o Google Books Ngrams (http://books.google.com/ngrams). Os dados não são copiados neste repositório.
