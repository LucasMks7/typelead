// A tela: abre o vídeo, consegue o texto e conduz a prática.

import { contar, impedimento, textoDoTrecho, tocarNaPalavra } from "./anotacoes.js";
import { ErroDaApi, SemServidor, ateVoltar, enviarJson, insistir, pedir, transcrever } from "./api.js";
import { PlayerDoArquivo, ehDoComputador, identificar, tituloDoArquivo } from "./arquivo.js";
import { acaoDaTecla } from "./atalhos.js";
import "./fechado.js";
import { ligarCampo } from "./campo.js";
import { levarAnuladas, separar } from "./correcao.js";
import { criar, desenharErro, desenharPalavra, marcar, mostrarCursor } from "./desenho.js";
import { PlayerDaExtensao, naExtensao } from "./extensao.js";
import { QUANDO_CORRIGIR, Resposta } from "./ditado.js";
import { Gravacao, pedirSomDaAba } from "./gravador.js";
import { escreverLetreiro, mostrarRecentes, mostrarResumo, mostrarSemana } from "./inicio.js";
import { Lacunas, escolherOcultas } from "./lacunas.js";
import { ligarOpcoes } from "./opcoes.js";
import { Player } from "./player.js";
import {
  ENTRE_AS_FALAS,
  Pratica,
  Sequencia,
  andamento,
  duracaoDaFita,
  falaEm,
  fita,
  proximaQueFalta,
  relogio,
  trechoParaOuvir,
} from "./pratica.js";
import { fila, recuperada } from "./salvar.js";
import { tocar } from "./sons.js";
import { comDedo, manterTeclado, voltarAoDitado } from "./toque.js";

// No painel da extensão, o vídeo toca na página do YouTube ao lado. Guardado já,
// porque o endereço perde o "extensao" quando o vídeo abre.
const EXTENSAO = naExtensao();
if (EXTENSAO) document.body.dataset.extensao = "";
// O painel da extensão é estreito, mas tem teclado e mouse.
else ligarOpcoes();

const ORIGENS = {
  autor: "",
  automatica: "Legenda automática: pode ter erros",
  som: "Transcrita pelo som: pode ter erros",
  arquivo: "Legenda do seu arquivo",
};

// As palavras que a pessoa anulou nesta fala, pela posição.
const anuladasDe = (fala) => new Set(fala.anuladas ?? []);

const MODOS = {
  oculto: (fala) => new Lacunas(fala.texto, undefined, anuladasDe(fala)),
  lacunas: (fala) =>
    new Lacunas(fala.texto, escolherOcultas(separar(fala.texto).map(({ texto }) => pesos.get(texto) ?? 1)), anuladasDe(fala)),
  livre: (fala) => new Resposta(fala.texto, anuladasDe(fala)),
};

// As palavras da fala que a pessoa já pode ver.
const A_VISTA = "#fala.a-vista [data-posicao], #fala .a-mostra";

const $ = (id) => document.getElementById(id);

// As opções em botões: modo, quando corrigir e velocidade.
const escolhas = (nome) => [...document.querySelectorAll(`input[name="${nome}"]`)];
const escolhido = (nome) => escolhas(nome).find((opcao) => opcao.checked).value;

function escolher(nome, valor) {
  const opcao = escolhas(nome).find(({ value }) => value === valor);
  if (opcao) opcao.checked = true;
}

let video; // o que o servidor disse do vídeo aberto
let player;
let pratica;
let traducaoAberta = false;
let pesos = new Map(); // a chance de cada palavra ser escondida nas lacunas
const sequencia = new Sequencia();
let respostas; // por modo e fala: voltar a uma delas traz o que foi digitado
// Muda a cada vídeo aberto: uma resposta atrasada do anterior é ignorada.
let abertura = 0;

// Avisos

function avisar(texto, erro = false) {
  $("aviso").textContent = texto;
  $("aviso").classList.toggle("erro", erro);
  $("aviso").hidden = !texto;
}

const falhou = (erro) => avisar(erro.message, true);
const focarDitado = () => voltarAoDitado($("digitado"));

// Salvar

/** Na ordem em que aconteceram; sem contato, espera guardado no aparelho (js/fila.js). */
const salvar = (...pedido) =>
  fila.enviar(...pedido).catch((erro) => avisar(`Isto não foi salvo. ${erro.message}`, true));

// Abrir um vídeo

async function abrir(link, novo = false, insistindo = false) {
  abertura += 1;
  const vez = abertura;
  limpar();
  avisar("Procurando o vídeo e a legenda…");
  $("abrir").querySelector("button").disabled = true;
  try {
    const achado = await enviarJson("/api/videos", { link, novo });
    if (vez !== abertura) return;
    video = achado;
    $("titulo").textContent = achado.titulo;
    $("canal").textContent = achado.canal;
    document.title = `${achado.titulo} — typelead`;
    history.replaceState(null, "", `?v=${achado.id}`);
    $("ambiente").style.backgroundImage = `url("https://i.ytimg.com/vi/${achado.id}/hqdefault.jpg")`;
    if (!achado.incorporavel && !EXTENSAO) {
      avisar(
        "O dono deste vídeo só permite tocá-lo no site do YouTube. Abra o vídeo lá e clique no ícone do typelead, a extensão do Chrome.",
        true,
      );
      return;
    }

    irParaTela("sala");
    let criado;
    if (EXTENSAO) criado = await PlayerDaExtensao.criar(achado.id);
    else {
      const alvo = document.createElement("div");
      $("palco").replaceChildren(alvo);
      criado = await Player.criar(alvo, achado.id, (erro) => {
        if (vez === abertura && erro.definitivo) falhou(erro);
      });
    }
    if (vez !== abertura) {
      criado.destruir();
      return;
    }
    player = criado;
    avisar("");
    if (achado.falas.length > 0) await praticar(achado);
    else pedirTexto(achado.motivo);
  } catch (erro) {
    if (vez !== abertura) return;
    limpar();
    // Uma vez só: se for o próprio vídeo que derruba o programa, não adianta repetir.
    if (erro instanceof SemServidor && !insistindo) {
      avisar("O vídeo será aberto assim que o typelead voltar.");
      ateVoltar().then(() => vez === abertura && abrir(link, novo, true));
    } else falhou(erro);
  } finally {
    if (vez === abertura) $("abrir").querySelector("button").disabled = false;
  }
}

// Vídeo do computador

const DO_COMPUTADOR = "Vídeo do computador";

async function abrirDoComputador(arquivo) {
  abertura += 1;
  const vez = abertura;
  limpar();
  avisar("Abrindo o vídeo…");
  try {
    const id = await identificar(arquivo);
    let salvo;
    try {
      salvo = await pedir(`/api/videos/${id}`);
    } catch (erro) {
      // 404: é a primeira vez deste arquivo. Sem o servidor, ainda dá para tocar.
      if (!(erro instanceof ErroDaApi && erro.codigo === 404) && !(erro instanceof SemServidor)) throw erro;
    }
    if (vez !== abertura) return;
    video = salvo ?? {
      id,
      titulo: tituloDoArquivo(arquivo.name),
      canal: DO_COMPUTADOR,
      duracao: null,
      origem: null,
      falas: [],
      posicao: 0,
      motivo: "Este vídeo é do seu computador e ainda não tem texto.",
    };
    video.arquivo = arquivo;
    $("titulo").textContent = video.titulo;
    $("canal").textContent = DO_COMPUTADOR;
    document.title = `${video.titulo} — typelead`;
    history.replaceState(null, "", `?v=${id}`);
    $("buscar-de-novo").hidden = true;

    irParaTela("sala");
    const tag = document.createElement("video");
    $("palco").replaceChildren(tag);
    const criado = await PlayerDoArquivo.criar(tag, arquivo);
    if (vez !== abertura) {
      criado.destruir();
      return;
    }
    player = criado;
    video.duracao ||= player.duracao || null;
    avisar("");
    if (video.falas.length > 0) await praticar(video);
    else pedirTexto(video.motivo);
  } catch (erro) {
    if (vez !== abertura) return;
    limpar();
    falhou(erro);
  }
}

/** O arquivo vai inteiro ao servidor, neste computador: não precisa tocar o vídeo. */
async function transcreverArquivo() {
  const vez = abertura;
  avisar("");
  // O relógio do vídeo é o da própria gravação: duas marcas, do começo ao fim.
  const duracao = Math.min(player.duracao || 100_000, 100_000);
  const marcas = [
    { gravado: 0, video: 0 },
    { gravado: duracao, video: duracao },
  ];
  try {
    mostrarEtapa("Enviando o vídeo para a transcrição, neste computador…");
    const falas = await transcrever({ som: video.arquivo, marcas }, ({ estado, progresso }) => {
      if (vez !== abertura) return;
      if (estado === "transcrevendo") mostrarEtapa(`Transcrevendo: ${Math.round(progresso * 100)}%`, progresso);
      else mostrarEtapa("Preparando o modelo. Na primeira vez, ele é baixado da internet…");
    });
    if (vez === abertura) await salvarFalas(falas, "som");
  } catch (erro) {
    if (vez !== abertura) return;
    falhou(erro);
    pedirTexto(video.motivo);
  }
}

function limpar() {
  gravando?.abort();
  player?.destruir();
  player = undefined;
  pratica = undefined;
  respostas = undefined;
  $("palco").replaceChildren();
  $("ambiente").style.backgroundImage = "";
  for (const id of ["sem-legenda", "pratica", "fita"]) $(id).hidden = true;
  $("buscar-de-novo").hidden = false;
  irParaTela("inicio");
}

/** "inicio" ou "sala". O campo do link vai junto: grande no início, no topo na sala. */
function irParaTela(tela) {
  document.body.dataset.tela = tela;
  $("inicio").hidden = tela !== "inicio";
  $("sala").hidden = tela !== "sala";
  $(tela === "inicio" ? "vaga-inicio" : "vaga-topo").append($("abrir"));
}

// Sem legenda: transcrever ou abrir um arquivo

let gravando;

function pedirTexto(motivo) {
  const duracao = video.duracao || player.duracao;
  $("motivo").textContent = motivo ?? "";
  $("duracao-do-som").textContent = duracao ? ` (${relogio(duracao)})` : "";
  const local = ehDoComputador(video.id);
  // Gravar o som da aba do YouTube pelo painel ainda não foi feito, e o Chrome do
  // celular não grava abas.
  const semGravar = !local && !navigator.mediaDevices?.getDisplayMedia;
  $("transcrever").parentElement.hidden = EXTENSAO || semGravar;
  if (semGravar) $("motivo").append(" Para transcrever pelo som, abra este vídeo no typelead do computador; depois, ele aparece aqui.");
  $("como-pelo-som").hidden = local;
  $("como-pelo-arquivo").hidden = !local;
  $("sem-legenda").hidden = false;
  $("escolhas").hidden = false;
  $("andamento").hidden = true;
}

function mostrarEtapa(texto, fracao) {
  $("escolhas").hidden = true;
  $("andamento").hidden = false;
  $("etapa").textContent = texto;
  if (fracao === undefined) $("barra").removeAttribute("value");
  else $("barra").value = fracao;
}

async function transcreverPeloSom() {
  if (ehDoComputador(video.id)) return transcreverArquivo();
  // Sem isto, a pessoa autorizaria o som de um vídeo que não vai tocar.
  if (player.impedimento) return falhou(player.impedimento);
  const vez = abertura;
  avisar("");
  let som;
  try {
    som = await pedirSomDaAba();
  } catch (erro) {
    // A pessoa fechou a janela do Chrome: não é um erro.
    if (erro.name !== "NotAllowedError") falhou(erro);
    return;
  }
  gravando = new AbortController();
  const { signal } = gravando;
  // Parar de compartilhar pela barra do Chrome vale como "parar aqui".
  som.faixa.addEventListener("ended", () => gravando?.abort());
  const duracao = player.duracao || video.duracao || Infinity;
  const atualizar = setInterval(() => {
    if (player) mostrarEtapa(`Ouvindo o vídeo: ${relogio(player.tempo)} de ${relogio(duracao)}`, player.tempo / duracao);
  }, 500);
  try {
    $("parar-aqui").hidden = false;
    mostrarEtapa("Ouvindo o vídeo…", 0);
    player.silenciar(false);
    const gravacao = new Gravacao(som.faixa, () => player?.tempo);
    await gravacao.iniciar();
    let gravado;
    try {
      await player.tocarParaGravar(0, duracao, signal);
    } finally {
      clearInterval(atualizar);
      $("parar-aqui").hidden = true;
      gravado = await gravacao.terminar();
      som.encerrar();
    }
    if (vez !== abertura) return;
    mostrarEtapa("Enviando para a transcrição, neste computador…");
    const falas = await transcrever(gravado, ({ estado, progresso }) => {
      if (vez !== abertura) return;
      if (estado === "transcrevendo") mostrarEtapa(`Transcrevendo: ${Math.round(progresso * 100)}%`, progresso);
      else mostrarEtapa("Preparando o modelo. Na primeira vez, ele é baixado da internet…");
    });
    if (vez === abertura) await salvarFalas(falas, "som");
  } catch (erro) {
    if (vez !== abertura) return;
    falhou(erro);
    pedirTexto(video.motivo);
  } finally {
    clearInterval(atualizar);
    som.encerrar();
    if (gravando?.signal === signal) gravando = undefined;
  }
}

async function abrirArquivo(arquivo) {
  const vez = abertura;
  avisar("");
  $("legenda").hidePopover();
  try {
    const { falas } = await pedir("/api/legendas", { method: "POST", body: arquivo });
    if (vez === abertura) await salvarFalas(falas, "arquivo");
  } catch (erro) {
    falhou(erro);
  }
}

/** Guarda as falas; com isso, cada uma ganha o número que as tentativas usam. */
async function salvarFalas(falas, origem) {
  const vez = abertura;
  const { id, titulo, canal } = video;
  const duracao = video.duracao || player.duracao || null;
  let salvo = { falas, origem, posicao: 0 };
  try {
    salvo = await insistir(() => enviarJson(`/api/videos/${id}/falas`, { titulo, canal, duracao, origem, falas }, "PUT"));
  } catch (erro) {
    // A transcrição levou a duração do vídeo: sem salvar, ainda dá para praticar.
    avisar(`As falas não foram salvas. ${erro.message}`, true);
  }
  if (vez === abertura) await praticar({ ...salvo, comeco: video.comeco });
}

// A prática

async function praticar({ falas, origem, posicao, comeco }) {
  const vez = abertura;
  await pesar(falas);
  if (vez !== abertura) return;
  // O tempo pedido no link vale mais que o ponto em que a pessoa parou.
  pratica = new Pratica(falas, comeco ? falaEm(falas, comeco) : posicao);
  respostas = { oculto: [], lacunas: [], livre: [] };
  $("sem-legenda").hidden = true;
  $("pratica").hidden = false;
  $("total").textContent = falas.length;
  $("origem").textContent = ORIGENS[origem];
  traducaoAberta = false;
  mostrarTraducao();
  montarFita();
  atualizar();
  focarDitado();
}

/** Sem os pesos, as lacunas ainda funcionam: todas as palavras com a mesma chance. */
async function pesar(falas) {
  const palavras = [...new Set(falas.flatMap(({ texto }) => separar(texto).map((palavra) => palavra.texto)))];
  try {
    const recebidos = await enviarJson("/api/pesos", { palavras, nivel: escolhido("nivel") });
    pesos = new Map(palavras.map((palavra, i) => [palavra, recebidos.pesos[i]]));
  } catch {
    pesos = new Map();
  }
}

/** Criada na primeira vez e guardada: as palavras sorteadas não mudam ao voltar. */
function respostaAtual() {
  const doModo = respostas[escolhido("modo")];
  doModo[pratica.indice] ??= MODOS[escolhido("modo")](pratica.fala);
  return doModo[pratica.indice];
}
const corrigeDigitando = () => escolhido("quando") === "digitando";

function montarFita() {
  const duracao = video.duracao || player.duracao;
  const blocos = fita(pratica.falas, duracao).map(({ esquerda, largura, altura }, indice) => {
    const bloco = document.createElement("button");
    bloco.type = "button";
    // Só a atual entra no Tab: centenas de paradas impediriam de passar dali.
    bloco.tabIndex = -1;
    bloco.style.left = `${esquerda}%`;
    bloco.style.width = `${largura}%`;
    bloco.style.setProperty("--altura", `${altura}%`);
    bloco.dataset.indice = indice;
    const rotulo = `Fala ${indice + 1}, em ${relogio(pratica.falas[indice].inicio)}`;
    bloco.title = rotulo;
    bloco.setAttribute("aria-label", rotulo);
    return bloco;
  });
  $("fita").replaceChildren(...blocos, criar("span", "", { className: "agulha", ariaHidden: "true" }));
  $("fita").hidden = false;
}

function atualizar() {
  respostaAtual().comecou(performance.now());
  $("numero").textContent = pratica.indice + 1;
  $("instante").textContent = relogio(pratica.fala.inicio);
  $("voltar").disabled = pratica.primeira;
  $("avancar").disabled = pratica.ultima;
  $("mostrar").textContent = pratica.mostrada ? "Esconder texto" : "Mostrar texto";
  $("mostrar").setAttribute("aria-pressed", String(pratica.mostrada));
  escolher("velocidade", String(pratica.velocidade));

  if ($("digitado").value !== respostaAtual().texto) $("digitado").value = respostaAtual().texto;
  atualizarFala();

  const errada = Boolean(pratica.fala.legenda_errada);
  $("legenda-errada").setAttribute("aria-pressed", String(errada));
  $("legenda-errada").disabled = pratica.fala.id === undefined;

  for (const bloco of blocosDaFita()) {
    const { acertada, feita, legenda_errada } = pratica.falas[bloco.dataset.indice];
    bloco.toggleAttribute("data-acertada", Boolean(acertada));
    bloco.toggleAttribute("data-feita", Boolean(feita));
    bloco.toggleAttribute("data-errada", Boolean(legenda_errada));
    const atual = Number(bloco.dataset.indice) === pratica.indice;
    bloco.toggleAttribute("aria-current", atual);
    bloco.tabIndex = atual ? 0 : -1;
  }
}

const blocosDaFita = () => [...$("fita").querySelectorAll("button")];

/** O texto da fala e a faixa da palavra escolhida, para ajustar ou para o caderno. */
function atualizarFala() {
  desenharFala();
  // Vista a resposta, tocar em uma palavra já não entrega nada.
  $("fala").classList.toggle("a-vista", pratica.mostrada || respostaAtual().acertou);
  mostrarConferir();
  mostrarAjuste();
  mostrarAnotacao();
}

const ROTULOS = { conferir: "Conferir", repetir: "Conferir", mostrar: "Ver resposta", avancar: "Próxima" };

/** O botão faz o que o Enter faria, e diz o que é. Com o campo vazio, não há o que conferir. */
function mostrarConferir() {
  const passo = respostaAtual().proximoPasso(pratica.mostrada);
  $("conferir").textContent = passo === "avancar" && pratica.ultima ? "Terminar" : ROTULOS[passo];
  $("conferir").disabled = passo === "repetir";
}

/** O texto da fala: escondido, corrigido ou à mostra. */
function desenharFala() {
  const resposta = respostaAtual();
  const { mostrada } = pratica;
  $("placar").textContent = placar(resposta, mostrada);
  $("placar").classList.toggle("certo", resposta.acertou);
  mostrarErros(resposta);

  const comLacunas = resposta instanceof Lacunas;
  $("fala").classList.toggle("com-lacunas", comLacunas && !resposta.semPalavras);
  $("digitado").classList.toggle("oculto", comLacunas);
  if (comLacunas && !resposta.semPalavras) {
    desenharLacunas(resposta, mostrada);
    return mostrarCursor($("fala"));
  }

  desenhado = undefined;
  $("fala").classList.remove("acertou", "errou");
  let itens = resposta.itens;
  if (corrigeDigitando() && !resposta.conferida && !mostrada) itens = resposta.parcial();
  if (itens?.length === 0) itens = null;

  const palavras = pratica.quantasPalavras;
  $("fala").classList.toggle("escondida", !itens && !mostrada);
  if (itens) {
    $("fala").replaceChildren(
      ...itens.flatMap((item, i) => {
        const marca = marcar(item, mostrada, 3 * i);
        // Só a palavra da fala, uma por vez, pode ser ajustada.
        if (item.palavras === 1) marca.dataset.posicao = item.posicao;
        return [marca, " "];
      }),
    );
  } else if (mostrada) {
    $("fala").replaceChildren(
      ...separar(pratica.fala.texto).flatMap(({ texto, colada }, posicao) => {
        const marca = criar("span", texto, { className: "palavra" });
        marca.dataset.posicao = posicao;
        return colada || posicao === 0 ? [marca] : [" ", marca];
      }),
    );
  }
  else $("fala").textContent = `${palavras} ${palavras === 1 ? "palavra" : "palavras"}. Ouça quantas vezes precisar.`;
  // O leitor de tela precisa saber que o texto é em inglês.
  if (itens || mostrada) $("fala").lang = "en";
  else $("fala").removeAttribute("lang");
}

// Desenhar de novo o que não mudou recomeçaria as animações.
let desenhado;
let nova = null; // a letra recém-digitada

/** A fala com pontos no lugar das letras escondidas. */
function desenharLacunas(resposta, mostrada) {
  const cursor = resposta.cursor(ditado.posicao());
  const vista = resposta.vista(corrigeDigitando());
  const estado = JSON.stringify([resposta.rodada, vista, cursor, mostrada]);
  if (estado === desenhado) return;
  desenhado = estado;
  // Com a classe, as letras novas repetiriam a onda da correção.
  $("fala").classList.remove("acertou", "errou");

  let ordem = 0;
  const partes = vista.flatMap((palavra) => {
    const desenhada = desenharPalavra(palavra, { mostrada, cursor, itens: resposta.itens, ordem, nova });
    ordem += palavra.letras ?? 0;
    return palavra.colada ? [desenhada] : [" ", desenhada];
  });
  nova = null;
  $("fala").classList.remove("escondida");
  $("fala").lang = "en";
  $("fala").replaceChildren(...partes);
}

/** A onda que percorre as letras quando a fala é conferida. */
function animarCorrecao(classe) {
  const fala = $("fala");
  fala.classList.remove("acertou", "errou");
  // Ler a posição obriga o navegador a ver a classe sair antes de ela voltar.
  void fala.offsetWidth;
  fala.classList.add(classe);
}

function placar(resposta, mostrada) {
  if (!resposta.conferida) return "";
  const { certas, total, sobras } = resposta.resumo;
  // Com o dedo, o botão já diz o que vem a seguir, e a linha precisa ser curta.
  const seguir = pratica.ultima ? "É a última fala do vídeo." : comDedo() ? "" : "Enter vai para a próxima.";
  if (resposta.acertou) return `Tudo certo${resposta.comAjuda ? ", com o texto à mostra" : ""}. ${seguir}`;
  const pontos = `${certas} de ${total} certas${sobras ? `, ${sobras} a mais` : ""}.`;
  if (mostrada) return `${pontos} ${seguir}`;
  return `${pontos} ${comDedo() ? "Corrija ou veja a resposta." : "Corrija e aperte Enter, ou só Enter para ver a resposta."}`;
}

let vezDeOuvir = 0;

/** `anterior`: a fala de onde a pessoa veio; sem ela, ouve de novo a atual. */
async function ouvir(anterior = pratica.indice) {
  const { indice } = pratica;
  const { inicio, fim } = trechoParaOuvir(pratica.falas, indice, { entre: escolhido("entre"), anterior });
  vezDeOuvir += 1;
  const vez = vezDeOuvir;
  avisar("");
  respostaAtual().ouviu(pratica.velocidade);
  document.body.toggleAttribute("data-tocando", true);
  acompanhar(vez);
  try {
    const resultado = await player.tocarFala(inicio, fim, pratica.velocidade);
    if (resultado === "fim") blocosDaFita()[indice]?.setAttribute("data-ouvida", "");
  } catch (erro) {
    falhou(erro);
  } finally {
    if (vez === vezDeOuvir) document.body.removeAttribute("data-tocando");
  }
}

/** A agulha da fita segue o vídeo enquanto a fala toca. */
function acompanhar(vez) {
  if (vez !== vezDeOuvir || !player || !pratica || !document.body.hasAttribute("data-tocando")) return;
  const total = duracaoDaFita(pratica.falas, video.duracao || player.duracao);
  $("fita").style.setProperty("--agulha", `${Math.min(100, (100 * player.tempo) / total)}%`);
  requestAnimationFrame(() => acompanhar(vez));
}

const ACOES = {
  voltar: () => mudar(() => pratica.voltar()),
  avancar: () => mudar(() => pratica.avancar()),
  repetir: () => ouvir(),
  mostrar: () => {
    pratica.mostrar(!pratica.mostrada);
    const resposta = respostaAtual();
    if (pratica.mostrada) {
      resposta.mostrou();
      if (resposta.itens && !resposta.acertou) salvarDesistencia(resposta);
    }
    atualizar();
  },
  conferir: () => {
    const resposta = respostaAtual();
    resposta.conferir();
    const { acertou } = resposta;
    if (acertou) pratica.fala.feita = true;
    if (acertou && !resposta.comAjuda) pratica.fala.acertada = true;
    const cresceu = sequencia.registrar(resposta);
    mostrarSequencia(cresceu);
    atualizar();
    animarCorrecao(acertou ? "acertou" : "errou");
    if (sonsLigados()) tocar(acertou ? "acerto" : "erro");
    salvarTentativa(resposta);
  },
  traduzir: () => {
    traducaoAberta = !traducaoAberta;
    if (traducaoAberta) respostaAtual().traduziu();
    mostrarTraducao();
  },
  enter: () => {
    const passo = respostaAtual().proximoPasso(pratica.mostrada);
    if (passo === "avancar" && pratica.ultima) chegarAoFim();
    else ACOES[passo]();
  },
  maisDevagar: () => {
    pratica.mudarVelocidade(-1);
    atualizar();
  },
  maisRapido: () => {
    pratica.mudarVelocidade(1);
    atualizar();
  },
};

async function mostrarTraducao() {
  $("traduzir").setAttribute("aria-pressed", String(traducaoAberta));
  $("traducao").hidden = !traducaoAberta;
  if (!traducaoAberta) return;
  const { fala } = pratica;
  if (fala.traducao) return escreverTraducao(fala.traducao);
  escreverTraducao("Traduzindo… Na primeira vez, o tradutor é baixado da internet (236 MB).");
  try {
    if (fala.id === undefined) throw new Error("Só uma fala salva pode ser traduzida.");
    fala.traducao = (await pedir(`/api/falas/${fala.id}/traducao`, { method: "POST" })).traducao;
    if (pratica?.fala === fala && traducaoAberta) escreverTraducao(fala.traducao);
  } catch (erro) {
    if (pratica?.fala === fala && traducaoAberta) escreverTraducao(erro.message);
  }
}

function escreverTraducao(texto) {
  $("traducao").textContent = texto;
  $("traducao").title = "Tradução automática: pode errar, principalmente em expressões";
}

function salvarTentativa(resposta) {
  if (pratica.fala.id === undefined) return;
  const tentativa = {
    fala_id: pratica.fala.id,
    rodada: resposta.rodada,
    modo: escolhido("modo"),
    corrigir: escolhido("quando"),
    texto: resposta.texto,
    com_ajuda: resposta.comAjuda,
    ...resposta.medidas(performance.now()),
    // A palavra anulada não é guardada: não conta para nada.
    itens: resposta.itens
      .filter(({ tipo }) => tipo !== "anulada")
      .map(({ tipo, posicao, esperada, digitada }) => ({ tipo, posicao, esperada, digitada })),
  };
  receberErros(resposta, "/api/tentativas", tentativa);
}

function salvarDesistencia(resposta) {
  if (pratica.fala.id === undefined) return;
  // Tentou e viu a resposta: a fala conta como feita, não como certa.
  pratica.fala.feita = true;
  const { repeticoes, velocidade, traduziu } = resposta.medidas(performance.now());
  receberErros(resposta, `/api/rodadas/${resposta.rodada}/desistencia`, { repeticoes, velocidade, traduziu }, "PUT");
}

async function receberErros(resposta, ...pedido) {
  const salvo = await salvar(...pedido);
  if (!salvo) return;
  resposta.erros = salvo.erros;
  if (salvo.resumo) mostrarResumo(salvo.resumo);
  if (pratica && respostaAtual() === resposta) mostrarErros(resposta);
}

/** Por que errou cada palavra; só com a fala resolvida, para não entregar a resposta. */
function mostrarErros(resposta) {
  const resolvida = resposta.acertou || (pratica.mostrada && resposta.conferida);
  const erros = resolvida ? resposta.erros.filter((erro) => erro.diagnostico) : [];
  // Os que dizem algo vêm primeiro.
  erros.sort((a, b) => (a.diagnostico === "indefinido") - (b.diagnostico === "indefinido"));
  $("motivos").hidden = erros.length === 0;
  $("erros").replaceChildren(...erros.map((erro) => desenharErro(erro, (tipo) => trocarDiagnostico(erro, tipo))));
}

function trocarDiagnostico(erro, tipo) {
  erro.corrigido = tipo;
  salvar(`/api/erros/${erro.id}/diagnostico`, { tipo }, "PUT");
  if (comMouse) focarDitado();
}

// Sequência e fim do vídeo

function mostrarSequencia(cresceu) {
  $("sequencia").hidden = sequencia.atual < 2;
  $("sequencia-numero").textContent = sequencia.atual;
  if (!cresceu) return;
  $("sequencia").classList.remove("pulsou");
  void $("sequencia").offsetWidth;
  $("sequencia").classList.add("pulsou");
}

function chegarAoFim() {
  const { total, feitas, acertadas } = andamento(pratica.falas);
  const falta = proximaQueFalta(pratica.falas, pratica.indice);
  $("fim-titulo").textContent = feitas === total ? "Vídeo completo" : "Você chegou ao fim";
  const semAjuda = acertadas === total ? "todas sem ver o texto" : `${acertadas} sem ver o texto`;
  $("fim-texto").textContent =
    feitas === total
      ? `Você fez as ${total} falas, ${semAjuda}.`
      : `Você fez ${feitas} de ${total} falas, ${acertadas} sem ver o texto. Falta ${total - feitas}.`;
  $("fim-falta").hidden = falta === -1;
  $("fim").showModal();
  if (sonsLigados()) tocar("fim");
}

/** Muda de fala e já toca a nova. */
function mudar(movimento) {
  const anterior = pratica.indice;
  if (!movimento()) return;
  const { id } = video;
  const posicao = pratica.indice;
  if (pratica.fala.id !== undefined) salvar(`/api/videos/${id}/posicao`, { posicao }, "PUT");
  traducaoAberta = false;
  mostrarTraducao();
  atualizar();
  focarDitado();
  ouvir(anterior);
}

// Ligações

$("abrir").addEventListener("submit", (evento) => {
  evento.preventDefault();
  $("link").blur();
  abrir($("link").value);
});
$("transcrever").addEventListener("click", transcreverPeloSom);
$("parar-aqui").addEventListener("click", () => gravando?.abort());
$("video-do-pc").addEventListener("change", ({ target }) => {
  if (target.files[0]) abrirDoComputador(target.files[0]);
  target.value = "";
});
$("arquivo").addEventListener("change", ({ target }) => {
  if (target.files[0]) abrirArquivo(target.files[0]);
  target.value = "";
});
for (const id of ["voltar", "repetir", "avancar", "mostrar", "traduzir"]) {
  $(id).addEventListener("click", () => ACOES[id]());
}
$("conferir").addEventListener("click", () => ACOES.enter());
// A fala também: com o foco, a tela muda, e o dedo terminaria o toque em outro lugar.
manterTeclado("#pratica button, #pratica label, #fita button, #sons, #fala");
for (const opcao of escolhas("velocidade")) {
  opcao.addEventListener("change", () => {
    pratica.definirVelocidade(Number(opcao.value));
    atualizar();
  });
}
$("fim-falta").addEventListener("click", () => {
  $("fim").close();
  mudar(() => pratica.irPara(proximaQueFalta(pratica.falas, pratica.indice)));
});
$("fim-fechar").addEventListener("click", () => $("fim").close());
// Legenda errada: corrigir o texto da fala, ou, sem jeito, tirá-la da conta.
$("correcao-legenda").addEventListener("toggle", ({ newState }) => {
  if (newState !== "open" || !pratica) return;
  const { fala } = pratica;
  // O texto aparece para ser corrigido: antes do acerto, é uma ajuda.
  if (!respostaAtual().acertou) respostaAtual().mostrou();
  $("texto-certo").value = fala.texto;
  $("salvar-texto").disabled = fala.id === undefined;
  $("fora-da-conta").disabled = fala.id === undefined;
  $("fora-da-conta").textContent = fala.legenda_errada ? "Voltar a fala para a conta" : "Tirar a fala da conta";
  $("texto-certo").focus();
});

function salvarTexto() {
  const { fala, indice } = pratica;
  const texto = $("texto-certo").value.split(/\s+/).join(" ").trim();
  if (fala.id === undefined || !texto) return;
  $("correcao-legenda").hidePopover();
  if (texto === fala.texto) return;
  const anuladas = levarAnuladas(fala.texto, texto, anuladasDe(fala));
  salvar(`/api/falas/${fala.id}/texto`, { texto, anuladas }, "PUT");
  Object.assign(fala, {
    texto,
    anuladas: anuladas.map(({ posicao }) => posicao),
    legenda_errada: false,
    traducao: null,
  });
  anotacao.fala = undefined;
  // As palavras mudaram: as respostas desta fala recomeçam, com o texto já visto.
  for (const doModo of Object.values(respostas)) doModo[indice] = undefined;
  respostaAtual().mostrou();
  avisar("Texto corrigido. A fala continua na conta.");
  atualizar();
}

$("salvar-texto").addEventListener("click", salvarTexto);
$("texto-certo").addEventListener("keydown", (evento) => {
  // Enter salva; a fala é uma linha só.
  if (evento.key !== "Enter" || evento.isComposing) return;
  evento.preventDefault();
  salvarTexto();
});
$("fora-da-conta").addEventListener("click", () => {
  const { fala } = pratica;
  if (fala.id === undefined) return;
  $("correcao-legenda").hidePopover();
  fala.legenda_errada = !fala.legenda_errada;
  salvar(`/api/falas/${fala.id}/legenda-errada`, { errada: fala.legenda_errada }, "PUT");
  avisar(fala.legenda_errada ? "Fala fora da conta e do banco de palavras. Avançar passa por cima dela." : "");
  atualizar();
});

// Ajustar palavras: com o modo ligado, o clique numa palavra da fala a escolhe, e a
// faixa abaixo oferece mostrar, esconder ou anular. Nada é sorteado de novo, e o
// que foi digitado fica. Só a anulação é salva; mostrar e esconder valem para esta
// tentativa, como o sorteio das lacunas.
const ajuste = { ligado: false, posicao: null, indice: null };

function mostrarAjuste() {
  if (!pratica) return;
  if (ajuste.indice !== pratica.indice) Object.assign(ajuste, { posicao: null, indice: pratica.indice });
  $("ajustar").setAttribute("aria-pressed", String(ajuste.ligado));
  $("fala").classList.toggle("ajustando", ajuste.ligado);
  $("ajuste").hidden = !ajuste.ligado;
  for (const marcada of $("fala").querySelectorAll(".escolhida")) marcada.classList.remove("escolhida");
  const botoes = { mostrar: false, esconder: false, anular: false, desfazer: false };
  const resposta = respostaAtual();
  const lacunas = resposta instanceof Lacunas;
  const palavras = separar(pratica.fala.texto);
  let texto;
  if (!lacunas && !$("fala").querySelector("[data-posicao]")) {
    texto = "No texto livre, as palavras aparecem depois de corrigir ou de mostrar o texto.";
  } else if (ajuste.posicao === null) {
    texto = "Escolha uma palavra da fala.";
  } else {
    const { posicao } = ajuste;
    $("fala").querySelector(`[data-posicao="${posicao}"]`)?.classList.add("escolhida");
    const estado = lacunas ? resposta.estado(posicao) : resposta.anuladas.has(posicao) ? "anulada" : "a-mostra";
    // A palavra escondida não é dita aqui: a faixa só conta as letras.
    const letras = palavras[posicao].texto.replace(/[^\p{L}\p{N}]/gu, "").length;
    const nome = estado === "oculta" ? `A palavra ${posicao + 1} (${letras} ${letras === 1 ? "letra" : "letras"})` : `"${palavras[posicao].texto}"`;
    texto = `${nome}${estado === "anulada" ? " está fora da conta." : estado === "oculta" ? " está escondida." : " está à mostra."}`;
    botoes.mostrar = estado === "oculta";
    botoes.esconder = lacunas && estado === "a-mostra" && resposta.escondivel(posicao);
    botoes.anular = estado !== "anulada";
    botoes.desfazer = estado === "anulada";
  }
  $("ajuste-qual").textContent = texto;
  for (const [nome, visivel] of Object.entries(botoes)) $(`ajuste-${nome}`).hidden = !visivel;
}

/** A anulação vale para a fala: é salva e chega às respostas de todos os modos. */
function anularPalavra(sim) {
  const { fala, indice } = pratica;
  const { posicao } = ajuste;
  if (fala.id === undefined) return avisar("Esta fala ainda não foi salva.", true);
  const anuladas = anuladasDe(fala);
  if (sim) anuladas.add(posicao);
  else anuladas.delete(posicao);
  fala.anuladas = [...anuladas].sort((a, b) => a - b);
  const palavra = separar(fala.texto)[posicao].texto;
  salvar(`/api/falas/${fala.id}/anuladas/${posicao}`, { anulada: sim, palavra }, "PUT");
  // Anular a palavra substitui marcar a fala inteira como errada (o servidor faz o mesmo).
  if (sim && fala.legenda_errada) {
    fala.legenda_errada = false;
    avisar("A fala voltou para a conta: só a palavra anulada ficou de fora.");
  }
  for (const doModo of Object.values(respostas)) doModo[indice]?.anular(posicao, sim);
}

function ajustar(acao) {
  const resposta = respostaAtual();
  if (acao === "mostrar") {
    resposta.esconder(ajuste.posicao, false);
    // Uma palavra revelada antes do acerto é uma ajuda; esconder mais, não.
    resposta.mostrou();
  } else if (acao === "esconder") resposta.esconder(ajuste.posicao, true);
  else anularPalavra(acao === "anular");
  atualizar();
}

// Guardar no caderno: tocar em uma palavra que já está à vista a escolhe, e tocar em
// outra leva o trecho até ela. Na que ainda está escondida, o toque leva o cursor.
const anotacao = { fala: undefined, trecho: null, dito: "" };

const palavrasDoTrecho = ([de, ate]) =>
  [...$("fala").querySelectorAll("[data-posicao]")].filter(({ dataset }) => dataset.posicao >= de && dataset.posicao <= ate);

/** A faixa diz as palavras do trecho: nenhuma delas pode estar escondida. */
function estaAVista(trecho) {
  const palavras = palavrasDoTrecho(trecho);
  return palavras.length > 0 && palavras.every((palavra) => palavra.matches(A_VISTA));
}

function mostrarAnotacao() {
  if (anotacao.fala !== pratica.fala) Object.assign(anotacao, { fala: pratica.fala, trecho: null, dito: "" });
  // Voltar aos pontos esconde o que estava escolhido.
  if (anotacao.trecho && !estaAVista(anotacao.trecho)) anotacao.trecho = null;
  if (ajuste.ligado) Object.assign(anotacao, { trecho: null, dito: "" });
  const { trecho, dito } = anotacao;
  for (const marcada of $("fala").querySelectorAll(".anotada")) marcada.classList.remove("anotada");
  if (trecho) for (const palavra of palavrasDoTrecho(trecho)) palavra.classList.add("anotada");
  $("anotacao").hidden = !trecho && !dito;
  $("anotacao-guardar").hidden = !trecho;
  if (trecho) {
    const mais = trecho[0] === trecho[1] ? " Para uma expressão, toque também na última palavra." : "";
    $("anotacao-qual").replaceChildren(criar("b", textoDoTrecho(pratica.fala.texto, trecho), { lang: "en" }), mais);
  } else $("anotacao-qual").textContent = dito;
}

async function anotar() {
  const { fala, trecho } = anotacao;
  const palavras = [{ termo: textoDoTrecho(fala.texto, trecho), significado: "", frase: fala.texto, fala_id: fala.id }];
  const dizer = (dito) => {
    Object.assign(anotacao, { trecho: null, dito });
    mostrarAnotacao();
  };
  const motivo = impedimento(palavras);
  if (motivo) return dizer(motivo);
  dizer("Guardando…");
  let dito;
  try {
    dito = contar(await fila.enviar("/api/caderno", { palavras }));
  } catch (erro) {
    dito = `A palavra não foi guardada. ${erro.message}`;
    if (anotacao.fala !== fala) avisar(dito, true);
  }
  // A pessoa pode já estar em outra fala ou com outra palavra escolhida.
  if (pratica && anotacao.fala === fala && !anotacao.trecho) dizer(dito);
}

$("anotacao-guardar").addEventListener("click", anotar);
$("anotacao-fechar").addEventListener("click", () => {
  Object.assign(anotacao, { trecho: null, dito: "" });
  mostrarAnotacao();
});

$("ajustar").addEventListener("click", () => {
  ajuste.ligado = !ajuste.ligado;
  ajuste.posicao = null;
  atualizar();
  if (!ajuste.ligado) focarDitado();
});
$("ajuste-pronto").addEventListener("click", () => $("ajustar").click());
for (const acao of ["mostrar", "esconder", "anular", "desfazer"]) {
  $(`ajuste-${acao}`).addEventListener("click", () => ajustar(acao));
}
$("fala").addEventListener("click", ({ target }) => {
  const palavra = target.closest(ajuste.ligado ? "[data-posicao]" : A_VISTA);
  if (!palavra) return;
  const posicao = Number(palavra.dataset.posicao);
  if (ajuste.ligado) {
    ajuste.posicao = posicao;
    mostrarAjuste();
    return;
  }
  let trecho = tocarNaPalavra(anotacao.trecho, posicao);
  // Entre uma palavra e outra pode haver uma escondida: o trecho recomeça nesta.
  if (trecho && !estaAVista(trecho)) trecho = [posicao, posicao];
  Object.assign(anotacao, { trecho, dito: "" });
  mostrarAnotacao();
  // O Enter continua levando à próxima fala.
  focarDitado();
});
$("buscar-de-novo").addEventListener("click", () => {
  $("legenda").hidePopover();
  abrir(`https://www.youtube.com/watch?v=${video.id}`, true);
});
const ditado = ligarCampo({
  campo: $("digitado"),
  fala: $("fala"),
  resposta: () => pratica && respostaAtual(),
  escolhendo: (alvo) => ajuste.ligado || Boolean(alvo.closest(A_VISTA)),
  aoEnter: () => ACOES.enter(),
  aoMudar: (mudanca) => {
    nova = mudanca.nova ?? nova;
    // Nas lacunas, digitar com a resposta à mostra volta aos pontos.
    if (mudanca.digitando && pratica.mostrada && respostaAtual() instanceof Lacunas) {
      pratica.mostrar(false);
      atualizar();
    } else atualizarFala();
  },
});

function mudarPreferencia({ target }) {
  guardar(target.name, target.value);
  anunciarSePuder();
  if (!pratica) return;
  if (target.name === "modo") pratica.mostrar(false);
  atualizar();
}

async function mudarNivel({ target }) {
  guardar("nivel", target.value);
  if (!pratica) return;
  const vez = abertura;
  await pesar(pratica.falas);
  if (vez !== abertura || !pratica) return;
  // O que a pessoa já começou continua como estava.
  respostas.lacunas = respostas.lacunas.map((resposta) => (resposta?.texto || resposta?.itens ? resposta : undefined));
  atualizar();
}

/** Anunciar cada palavra digitada atropelaria o leitor de tela. */
function anunciarSePuder() {
  $("fala").ariaLive = corrigeDigitando() || escolhido("modo") !== "livre" ? "off" : "polite";
}

// Escolhida uma opção com o mouse, o foco volta ao ditado. Com o teclado, não: cada
// seta muda a opção, e o foco fugiria na primeira.
let comMouse = false;
document.addEventListener("pointerdown", () => (comMouse = true), true);
document.addEventListener("keydown", () => (comMouse = false), true);
for (const opcao of [...escolhas("modo"), ...escolhas("quando"), ...escolhas("entre")]) opcao.addEventListener("change", mudarPreferencia);
for (const opcao of escolhas("nivel")) opcao.addEventListener("change", mudarNivel);
for (const nome of ["modo", "nivel", "quando", "velocidade", "entre"]) {
  for (const opcao of escolhas(nome)) {
    // O clique no rótulo só passa o foco à opção depois do "change".
    opcao.addEventListener("click", () => comMouse && pratica && focarDitado());
  }
}

const sonsLigados = () => $("sons").getAttribute("aria-pressed") === "true";

$("sons").addEventListener("click", () => {
  $("sons").setAttribute("aria-pressed", String(!sonsLigados()));
  guardar("sons", String(sonsLigados()));
  if (sonsLigados()) tocar("acerto");
});

$("fita").addEventListener("click", ({ target }) => {
  if (target.dataset.indice) mudar(() => pratica.irPara(Number(target.dataset.indice)));
});

// Clicado com o mouse, o botão devolve o foco ao ditado. Pelo teclado, o foco
// continua onde está.
document.addEventListener("click", (evento) => {
  if (pratica && evento.detail > 0 && evento.target.closest("#pratica button, #fita button, #sons")) focarDitado();
});

function onde(alvo) {
  if (alvo.id === "digitado") return "ditado";
  if (alvo.matches("input, textarea, select")) return "campo";
  return alvo.matches("button, a") ? "botao" : undefined;
}

document.addEventListener("keydown", (evento) => {
  if (!pratica || evento.defaultPrevented || $("fim").open) return;
  const acao = acaoDaTecla(evento, onde(evento.target));
  if (!acao) return;
  evento.preventDefault();
  // Segurar o Enter não pode conferir, mostrar e avançar de uma vez.
  if (evento.repeat && evento.key === "Enter") return;
  ACOES[acao]();
});

// Depois de um clique no vídeo, o teclado ficaria preso dentro do player. Com o dedo,
// não há teclado para prender.
window.addEventListener("blur", () => {
  if (comDedo()) return;
  setTimeout(() => {
    if (pratica && document.activeElement?.tagName === "IFRAME") {
      document.activeElement.blur();
      window.focus();
      $("digitado").focus();
    }
  }, 0);
});

// A preferência fica neste navegador. Com o armazenamento bloqueado, vale só até
// recarregar.

function guardar(nome, valor) {
  try {
    localStorage.setItem(nome, valor);
  } catch {
    // Sem armazenamento: nada a fazer.
  }
}

function guardado(nome) {
  try {
    return localStorage.getItem(nome);
  } catch {
    return null;
  }
}

const aceitos = { modo: Object.keys(MODOS), nivel: ["iniciante", "intermediario", "avancado"], quando: QUANDO_CORRIGIR, entre: ENTRE_AS_FALAS };
for (const [nome, valores] of Object.entries(aceitos)) {
  if (valores.includes(guardado(nome))) escolher(nome, guardado(nome));
}
if (guardado("sons") === "false") $("sons").setAttribute("aria-pressed", "false");
anunciarSePuder();

// Ao abrir a página

async function comecar() {
  const endereco = new URLSearchParams(location.search);
  const pedido = endereco.get("v");
  // O navegador não guarda o caminho do arquivo: só a pessoa pode escolhê-lo de novo.
  if (ehDoComputador(pedido)) {
    history.replaceState(null, "", location.pathname);
    avisar("Para continuar o vídeo do computador, escolha o arquivo de novo.");
    escreverLetreiro();
  } else if (pedido) {
    const link = `https://www.youtube.com/watch?v=${pedido}${endereco.has("t") ? `&t=${endereco.get("t")}` : ""}`;
    $("link").value = link;
    // A posição e as falas feitas dependem do que ainda não tinha sido salvo.
    recuperada.then(() => abertura === 0 && abrir(link));
  } else escreverLetreiro();
  try {
    await recuperada;
    const [resumo, videos] = await insistir(() => Promise.all([pedir("/api/resumo"), pedir("/api/videos")]));
    mostrarResumo(resumo);
    mostrarSemana(resumo);
    mostrarRecentes(videos);
    const { total } = await pedir("/api/revisao");
    $("revisar").hidden = total === 0;
    $("revisar").textContent = `Revisar ${total} ${total === 1 ? "palavra" : "palavras"}`;
  } catch (erro) {
    falhou(erro);
  }
}

comecar();
