# typelead

Treino de inglês com vídeos.

A pessoa escolhe um vídeo, ouve uma fala por vez e digita o que entendeu. O programa corrige, descobre por que ela errou e traz o trecho de volta no dia certo.

O repositório se chama `typelead`; a pasta local, `04-typelead`.

## Objetivo

- **Uso pessoal:** treinar escuta e vocabulário de inglês todos os dias, com vídeos de que o Lucas gosta.
- **Repertório:** mostrar um produto completo, com Python, SQL, interface web, processamento de fala local e testes.

## O que nos diferencia

A ideia de digitar junto com vídeos já existe em outros sites. O que este projeto tenta fazer melhor:

1. **Falas de tamanho bom.** A legenda original traz linhas de 1 palavra e linhas de 35. O programa junta as curtas e divide as longas.
2. **Lacunas escolhidas por motivo.** Esconde as palavras que valem a pena treinar, conforme o nível e o histórico de erros. A escolha é um sorteio em que cada palavra tem um peso.
3. **Diagnóstico do erro.** Separa erro de digitação, palavra desconhecida e palavra conhecida que o ouvido não pegou.
4. **Revisão espaçada com o trecho original.** A palavra errada volta dias depois, no áudio em que apareceu.
5. **Sem cota de minutos e sem assinatura.** Roda no PC; os dados são do usuário e saem para o Anki.
6. **Aceita qualquer link do YouTube**, com ou sem legenda. Os limites estão mais abaixo.

## Modos

| Modo | O que a pessoa faz | Quando entra |
| --- | --- | --- |
| Tudo oculto | Ouve e completa a fala inteira, vendo quantas letras tem cada palavra | Primeira versão utilizável |
| Lacunas | Igual, com metade das palavras à mostra | Primeira versão utilizável |
| Texto livre | Ouve e digita a fala inteira, sem pista | Primeira versão utilizável |
| Revisão | Refaz os trechos vencidos | Segunda etapa |
| Assistir | Vê o vídeo com a legenda que acompanha | Segunda etapa |
| Repetição em voz alta | Grava a própria fala e compara | Depois da v1.0 |

## Decisões

- **Formato:** programa local que abre no navegador, em `http://localhost`. Não há servidor na internet, conta nem login. O uso pelo celular muda isso em duas etapas (seção Celular).
- **Servidor:** Python com FastAPI. Guarda os dados, prepara as falas e escolhe lacunas e revisões.
- **Interface:** HTML, CSS e JavaScript em módulos, sem framework nem etapa de build no começo. A correção letra a letra fica no navegador, porque precisa responder na hora; os testes usam o `node --test`.
- **Banco:** SQLite, com SQL escrito à mão. É parte do objetivo de currículo.
- **Vídeo:** player oficial incorporado do YouTube, ou arquivo do próprio PC na tag `<video>`. O programa não baixa o vídeo do YouTube. Quando o dono proíbe a incorporação, entra a extensão.
- **Transcrição:** faster-whisper, reaproveitando o que foi medido no transcritor de aulas. Na GTX 1050 Ti, `large-v3-turbo` em `int8`. Aqui será usado o tempo de cada palavra. A velocidade foi medida em português; em inglês será medida na sessão 44.
- **Tradução:** OPUS-MT inglês-português, no processador, pelo CTranslate2 que o faster-whisper já traz. Só quando a pessoa pede.
- **Frequência das palavras:** biblioteca `wordfreq` (Apache 2.0, dados CC BY-SA 4.0), como dependência; os dados não entram no repositório.
- **Revisão espaçada:** algoritmo FSRS, pela biblioteca `fsrs` (licença MIT).
- **IA paga:** nenhuma no caminho principal. Explicações começam por um dicionário offline.

## Qualquer link do YouTube

Requisito do Lucas: colar o link de qualquer vídeo do YouTube e praticar. Dois problemas precisam de solução: conseguir o texto e conseguir tocar.

**Formatos de link:** `watch`, `youtu.be`, Shorts, lives gravadas, `embed`, YouTube Music, versão de celular, com `t=` ou dentro de uma playlist. Todos viram o mesmo identificador de vídeo.

**Texto**, na ordem em que o programa tenta:

1. **Legenda do autor**, lida pelo link com o yt-dlp, sem baixar o vídeo.
2. **Legenda automática** do YouTube, do mesmo jeito. Erra mais; a tela avisa.
3. **Transcrição local.** Se não há legenda, ou se o YouTube recusar o pedido, o programa grava o som da aba enquanto o vídeo toca, com autorização da pessoa, e o Whisper transcreve no PC. Leva a duração do vídeo. O som gravado é apagado depois da transcrição.

A pessoa também pode abrir um arquivo `.srt` ou `.vtt`, ou um vídeo próprio do PC.

**Reprodução:**

1. **Player incorporado** do YouTube, na tela do programa.
2. **Extensão do Chrome**, para o vídeo cujo dono não permite incorporação: o treino aparece na própria página do YouTube, onde o vídeo pode tocar.

**O que fica de fora:** vídeo privado ou removido, bloqueado no país, pago ou com DRM. Vídeo com restrição de idade ou só para membros depende de a conta da pessoa ter acesso, e só pela extensão. O programa não usa tokens nem plugins para passar por verificações do YouTube. Vídeo sem fala em inglês abre, mas não tem o que praticar.

A API oficial do YouTube não resolve a legenda: ela só permite baixá-la a quem pode editar o vídeo.

**Provado na sessão 41:** o Chrome inclui o som do player incorporado na gravação da aba ([docs/player.md](docs/player.md)).

**Provado na sessão 56:** a extensão controla a tag `<video>` da página do YouTube com a mesma precisão do vídeo do computador, troca a dublagem automática pelo áudio original e espera os anúncios ([docs/extensao.md](docs/extensao.md)). Falta o painel aberto pelo ícone no Chrome do Lucas.

## Dados principais

| Tabela | O que guarda |
| --- | --- |
| `videos` | Origem, título, duração e o ponto em que a pessoa parou |
| `falas` | Início, fim, texto, tradução e ordem dentro do vídeo; trocar a legenda cria outra versão |
| `palavras_sabidas` | As que a pessoa marcou como "já sei". A situação das outras é calculada de `itens`; a frequência vem do `wordfreq`. Cada forma conta separada: "go" e "went" são duas palavras |
| `tentativas` | Uma resposta: modo, texto digitado, repetições, velocidade, dicas e duração |
| `itens` | Cada palavra de uma tentativa: a esperada, a digitada, se estava certa e o diagnóstico |
| `desistencias` | Quando a pessoa pediu a resposta |
| `cartoes` | Estado da revisão espaçada de cada palavra |
| `revisoes` | Cada resposta da revisão: a nota, o que foi digitado e quanto ouviu |

## Como descobrir o tipo do erro

| Sinal | Diagnóstico |
| --- | --- |
| Diferença de uma letra, ou tecla vizinha, em palavra já acertada antes ou consertada sem ouvir de novo | Digitação |
| Acertou depois de reduzir a velocidade ou repetir, ou desistiu de palavra já acertada antes | Escuta |
| Desistiu de palavra nova depois de ouvir devagar ou de pedir a tradução | Vocabulário |
| Trocou por palavra de som igual (*their* e *there*) | Homófono |
| `don't` no lugar de `do not`, pontuação ou maiúscula | Não conta como erro |
| Nenhum dos sinais | Indefinido, em vez de um palpite |

São regras simples, que podem ser explicadas e testadas. A medida de sucesso é quantas vezes o Lucas discorda do diagnóstico; cada discordância fica salva em `itens.corrigido`.

## Celular

O mesmo perfil no PC e no celular: progresso, palavras, caderno e revisão. O perfil é de uma pessoa só. O celular é Android.

**Um banco só, em vez de dois que se sincronizam.** Os dois aparelhos abrem o mesmo servidor. Com uma cópia em cada um, seria preciso resolver conflitos entre revisões da mesma palavra feitas nos dois.

| Etapa | Onde fica o servidor | O que dá para fazer |
| --- | --- | --- |
| 1 | No PC, ligado. O celular chega a ele por uma rede privada (Tailscale, plano gratuito), com HTTPS | Tudo, inclusive abrir um link novo |
| 2 | Em uma máquina virtual gratuita na nuvem, na mesma rede privada | Praticar e revisar com o PC desligado. Link novo, transcrição e tradução esperam o PC |

- **Por que rede privada:** o programa não fica exposto na internet, e quem entra é o aparelho autorizado. Não é preciso escrever nem proteger uma tela de login.
- **Por que o PC continua na etapa 2:** há muitos relatos de que o YouTube recusa os pedidos de legenda que saem de servidores. Além disso, o Whisper precisa da placa de vídeo. O PC vira a oficina: busca os pedidos da fila e devolve as falas prontas.
- **Por que uma máquina virtual:** roda o mesmo Python e o mesmo SQLite. Os serviços gratuitos sem servidor pediriam reescrever o servidor em outra linguagem ou o SQL para outro banco.
- **HTTPS é obrigatório:** o navegador só libera `crypto.randomUUID`, usado em cada resposta, em página segura ou em `localhost`.

**O que impede o uso no celular hoje** (medido em 28/12/2026, com o Chrome no tamanho de um celular):

| Problema | Correção |
| --- | --- |
| O servidor recusava qualquer nome que não fosse `localhost`, e qualquer origem HTTPS | Feito: `typelead --celular NOME` aceita um nome a mais, só do Tailscale; o endereço real fica fora do repositório |
| Com o programa fechado, o Tailscale responde 502, e a página dava a tentativa como recusada | Feito: a página espera e salva quando o programa volta |
| O teclado do Android compõe a palavra, e as letras só apareciam nas lacunas depois do espaço | Feito: a fala é desenhada durante a composição, e o campo só é arrumado no fim dela |
| Não havia botão para corrigir, só o Enter | Feito: botão Conferir, que muda para Ver resposta e Próxima |
| Tocar em Ouvir abria o teclado | Feito: com o dedo, os botões não mudam o foco |
| Com o teclado aberto, tocar em uma palavra o fechava, sem levar o cursor | Feito: a fala também não muda o foco |
| O teclado aberto cobria os controles e o placar | Feito: o teclado encolhe a página, e ela mostra só o vídeo, a fala e os botões do momento; o resto fica em Opções |
| Um pedido repetido por falha da rede era salvo duas vezes, e um acerto passava a valer por dois | Feito: um identificador por pedido (`Idempotency-Key`), com índice único no banco |
| A fila do que falta salvar vivia na memória da aba, que o celular fecha quando quer | Feito: o pedido é escrito no aparelho antes de sair, com a hora da resposta, e só é apagado quando o servidor confirma |
| Com o PC desligado, o pedido ficava pendurado, sem aviso | Feito: limite de espera; o pedido demorado só é abandonado se o programa parar de dar sinal |

**Verificado em um celular de verdade (28/12/2026):** o player do YouTube toca a fala com um toque, com o áudio em inglês, e tudo funciona também no 4G.

## Caderno

As palavras que a pessoa encontra em qualquer lugar e quer aprender. É diferente de Suas palavras, que nasce dos erros nos vídeos.

- **Guardar:** digitando na página do caderno (uma ou várias), tocando em uma palavra da fala durante a prática ou pelo menu Compartilhar do Android. Só a palavra é obrigatória; significado e frase podem ficar para depois. Vale expressão, como "give up on".
- **A fala de origem:** o termo pode ser editado para "give up", e a fala continua dizendo "gave up". Por isso o trecho original fica guardado ao lado: é ele que diz onde abrir a lacuna. É o texto, e não a posição da palavra, porque a legenda ainda pode ser corrigida.
- **Compartilhar só preenche.** O endereço que recebe o que veio de outro aplicativo não salva nada: qualquer site poderia levar a pessoa até ele.
- **Estudar:** fila própria, com três escolhas na Revisão: **Dos vídeos**, **Do caderno** ou **Tudo junto**. Em Tudo junto, a palavra que está nas duas filas aparece uma vez, e a resposta vale para as duas.
- **O cartão:** se a palavra aparece em uma fala salva, toca o trecho, com a lacuna. Se não, mostra o significado e a frase com a lacuna, e a voz do próprio aparelho lê a palavra.
- **Significado:** a pessoa escreve ou aceita a sugestão do dicionário offline (sessão 58).

| Tabela | O que guarda |
| --- | --- |
| `caderno` | Palavra ou expressão, significado, frases, se foi arquivada, a fala de onde veio e as palavras como foram ditas nela. O estado da revisão entra com a sessão que o usa |
| `revisoes_do_caderno` | Cada resposta: a nota, o que foi digitado e quanto ouviu |

A tabela é separada de `cartoes` porque ali a chave é a palavra sem espaços: "give up" viraria "giveup", e as duas filas dividiriam a mesma data.

## Riscos

| Risco | O que fazer |
| --- | --- |
| O YouTube recusar o pedido da legenda | Transcrever pelo som da aba ou abrir um arquivo de legenda |
| O som gravado da aba não dar uma boa transcrição | Medir na sessão 44; a gravação em si já foi validada |
| O dono do vídeo proibir a incorporação | Avisar ao abrir e praticar pela extensão, no painel ao lado do vídeo |
| O YouTube tocar uma dublagem automática no lugar do inglês | A extensão troca para a faixa original antes de cada fala. No player incorporado, ainda não verificado |
| Erro 153 do player, por falta do cabeçalho `Referer` | Servir por HTTP, nunca por `file://`. Testado: não ocorre |
| O player parar fora do ponto exato | Medido: até 9 ms de atraso, sem precisar de margem ([docs/player.md](docs/player.md)) |
| Legenda fora de sincronia com o áudio | Ajuste de atraso por vídeo |
| O player não tocar com um toque no celular | Testado: toca |
| A máquina gratuita na nuvem sair do ar ou mudar de regra | Cópia diária do banco no PC, que volta a ser o servidor |
| O projeto crescer demais antes de ser usado | Versão utilizável na sessão 49; o resto só depois de uso real |

## Cuidados

- Código, textos, nome e visual próprios. Nada é copiado de outro site.
- O repositório nunca leva vídeos, áudios, legendas de terceiros, o banco ou modelos. Os testes usam frases escritas para eles ou material de licença livre.
- Uso pessoal. O README deve avisar que os Termos de Serviço do YouTube restringem o acesso automatizado e os downloads.
- O banco fica em `%APPDATA%`, e os modelos e o ambiente virtual, fora do OneDrive.
- O servidor escuta apenas em `127.0.0.1`. O celular chega pela rede privada, que repassa o pedido.
- Conferir a licença de toda lista de frequência, dicionário e modelo de tradução antes de adotar.

## Pronto quando

- Do link à primeira fala praticada passam menos de 30 segundos, em um vídeo com legenda.
- Em uma lista de 20 links variados (Shorts, live, música, sem legenda, incorporação bloqueada), todo vídeo que a conta consegue assistir pode ser praticado.
- Um vídeo sem legenda pode ser praticado sem serviço pago.
- Os erros de um dia voltam na revisão, com o trecho original.
- O Lucas usou o programa em 10 dias diferentes, e o painel mostra a evolução.

## Depois da v1.0

Repetição em voz alta, explicação com IA opcional, modo de ordenar as palavras e outros idiomas.
