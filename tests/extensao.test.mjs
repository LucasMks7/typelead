import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

import { idDoVideo } from "../extensao/endereco.js";
import { criarTocador } from "../extensao/tocador.js";
import { PlayerDaExtensao, naExtensao } from "../src/typelead/web/js/extensao.js";

const EXTENSAO = new URL("../extensao/", import.meta.url);
const WEB = new URL("../src/typelead/web/js/", import.meta.url);
const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

// O painel, visto pela prática: recebe pedidos e responde quando o teste mandar.
class PainelFalso {
  pedidos = [];
  constructor(ouvido, origem = "chrome-extension://abcdef") {
    this.ouvido = ouvido;
    this.origem = origem;
  }
  postMessage(dados) {
    this.pedidos.push(dados);
  }
  responder(dados, { origem = this.origem, fonte = this } = {}) {
    const evento = new Event("message");
    Object.assign(evento, { data: { typelead: 1, ...dados }, origin: origem, source: fonte });
    this.ouvido.dispatchEvent(evento);
  }
  get ultimo() {
    return this.pedidos.at(-1);
  }
}

async function criarPlayer({ video = "abcdefghijk", relogio = () => 0 } = {}) {
  const ouvido = new EventTarget();
  const painel = new PainelFalso(ouvido);
  const criando = PlayerDaExtensao.criar("abcdefghijk", { painel, ouvido, relogio });
  assert.equal(painel.ultimo.acao, "preparar");
  painel.responder({ numero: painel.ultimo.numero, resposta: { video, duracao: 120, tempo: 3 } });
  return { player: await criando, painel, ouvido };
}

test("a prática sabe se foi aberta pelo painel", () => {
  const janela = { location: { search: "?v=abc&extensao=1" } };
  janela.parent = {};
  assert.ok(naExtensao(janela));
  janela.parent = janela;
  assert.ok(!naExtensao(janela), "fora de um iframe, não");
  assert.ok(!naExtensao({ location: { search: "?v=abc" }, parent: {} }));
});

test("o player da extensão prepara a aba e confere o vídeo", async () => {
  const { player } = await criarPlayer();
  assert.equal(player.duracao, 120);
  assert.equal(player.tempo, 3);
  assert.equal(player.impedimento, undefined);
  await assert.rejects(criarPlayer({ video: "outrovideo1" }), /mudou de vídeo/);
});

test("tocar uma fala espera a resposta da página e guarda o tempo", async () => {
  let agora = 1000;
  const { player, painel } = await criarPlayer({ relogio: () => agora });
  const tocando = player.tocarFala(10, 12, 0.5);
  assert.deepEqual(
    { acao: painel.ultimo.acao, inicio: painel.ultimo.inicio, fim: painel.ultimo.fim, velocidade: painel.ultimo.velocidade },
    { acao: "tocar", inicio: 10, fim: 12, velocidade: 0.5 },
  );
  // Enquanto toca, o tempo é estimado pelo relógio, sem pedir à página.
  agora += 2000;
  assert.equal(player.tempo, 11);
  agora += 10_000;
  assert.equal(player.tempo, 12, "nunca passa do fim");
  painel.responder({ numero: painel.ultimo.numero, resposta: { resultado: "fim", tempo: 12.004 } });
  assert.equal(await tocando, "fim");
  assert.equal(player.tempo, 12.004);
});

test("só o painel da extensão responde à prática", async () => {
  const { player, painel } = await criarPlayer();
  const tocando = player.tocarFala(1, 2);
  const { numero } = painel.ultimo;
  painel.responder({ numero, resposta: { resultado: "fim" } }, { origem: "https://www.youtube.com" });
  painel.responder({ numero, resposta: { resultado: "fim" } }, { fonte: {} });
  const ainda = await Promise.race([tocando, esperar(20).then(() => "esperando")]);
  assert.equal(ainda, "esperando");
  painel.responder({ numero, resposta: { resultado: "pausada", tempo: 1.5 } });
  assert.equal(await tocando, "pausada");
});

test("o erro da página chega à prática com a mensagem dela", async () => {
  const { player, painel } = await criarPlayer();
  const tocando = player.tocarFala(1, 2);
  painel.responder({ numero: painel.ultimo.numero, erro: { mensagem: "Um anúncio não acabou." } });
  await assert.rejects(tocando, /Um anúncio não acabou/);
});

test("fechar o player para o vídeo e solta quem esperava", async () => {
  const { player, painel } = await criarPlayer();
  const tocando = player.tocarFala(1, 2);
  player.destruir();
  assert.equal(painel.ultimo.acao, "parar");
  await assert.rejects(tocando, /painel foi fechado/);
});

test("dois players na mesma página não confundem as respostas", async () => {
  const a = await criarPlayer();
  const b = await criarPlayer();
  assert.notEqual(a.painel.ultimo.numero, b.painel.ultimo.numero);
});

test("o vídeo da aba vem do endereço do YouTube", () => {
  assert.equal(idDoVideo("https://www.youtube.com/watch?v=VKA8pnZ0Mic&t=30"), "VKA8pnZ0Mic");
  assert.equal(idDoVideo("https://www.youtube.com/shorts/aqz-KE-bpKQ"), "aqz-KE-bpKQ");
  assert.equal(idDoVideo("https://www.youtube.com/live/aqz-KE-bpKQ?si=x"), "aqz-KE-bpKQ");
  assert.equal(idDoVideo("https://www.youtube.com/"), null);
  assert.equal(idDoVideo("https://www.youtube.com/watch?v=curto"), null);
  assert.equal(idDoVideo("https://www.youtube.com.golpe.com/watch?v=VKA8pnZ0Mic"), null);
  assert.equal(idDoVideo("chrome://extensions"), null);
  assert.equal(idDoVideo("não é endereço"), null);
});

// A tag <video> do YouTube: o teste decide quando o tempo anda.
class VideoFalso extends EventTarget {
  currentTime = 0;
  duration = 200;
  playbackRate = 1;
  muted = false;
  paused = false;
  recusar;
  play() {
    if (this.recusar) return Promise.reject(Object.assign(new Error("não"), { name: this.recusar }));
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
}

function paginaFalsa() {
  const video = new VideoFalso();
  const raiz = { dataset: {} };
  const documento = new EventTarget();
  Object.assign(documento, {
    anuncio: false,
    documentElement: raiz,
    querySelector(seletor) {
      if (seletor === "#movie_player video.html5-main-video") return video;
      if (seletor === "#movie_player.ad-showing") return this.anuncio ? {} : null;
      return null;
    },
  });
  const tocar = criarTocador({
    document: documento,
    endereco: () => "https://www.youtube.com/watch?v=VKA8pnZ0Mic",
    esperar: (ms) => esperar(Math.min(ms, 5)),
  });
  return { video, documento, tocar };
}

test("preparar pausa o vídeo que o YouTube começou sozinho", async () => {
  const { video, tocar } = paginaFalsa();
  video.currentTime = 4;
  const estado = await tocar({ acao: "preparar" });
  assert.deepEqual(estado, { video: "VKA8pnZ0Mic", duracao: 200, tempo: 4 });
  assert.ok(video.paused);
});

test("com anúncio, preparar deixa o anúncio tocar e pausa o vídeo depois", async () => {
  const { video, documento, tocar } = paginaFalsa();
  documento.anuncio = true;
  const estado = await tocar({ acao: "preparar" });
  assert.equal(estado.duracao, 0, "a duração seria a do anúncio");
  assert.ok(!video.paused);
  documento.anuncio = false;
  await esperar(40);
  assert.ok(video.paused);
});

test("a fala toca na tag do YouTube e para no fim", async () => {
  const { video, tocar } = paginaFalsa();
  const tocando = tocar({ acao: "tocar", inicio: 30, fim: 32, velocidade: 0.75 });
  await esperar(15);
  assert.equal(video.playbackRate, 0.75);
  assert.equal(video.currentTime, 30);
  video.currentTime = 32.003;
  assert.deepEqual(await tocando, { resultado: "fim", tempo: 32.003 });
  assert.ok(video.paused);
});

test("a fala espera o anúncio acabar, e tocar o anúncio é o que o faz acabar", async () => {
  const { video, documento, tocar } = paginaFalsa();
  documento.anuncio = true;
  video.paused = true;
  const tocando = tocar({ acao: "tocar", inicio: 5, fim: 6 });
  await esperar(20);
  assert.ok(!video.paused, "o anúncio foi posto para tocar");
  assert.equal(video.currentTime, 0, "sem pular dentro do anúncio");
  documento.anuncio = false;
  await esperar(30);
  assert.equal(video.currentTime, 5);
  video.currentTime = 6;
  assert.equal((await tocando).resultado, "fim");
});

test("se o Chrome recusa o play, a pessoa sabe o que fazer", async () => {
  const { video, documento, tocar } = paginaFalsa();
  video.recusar = "NotAllowedError";
  await assert.rejects(tocar({ acao: "tocar", inicio: 5, fim: 6 }), /Clique uma vez no vídeo/);
  documento.anuncio = true;
  video.paused = true;
  await assert.rejects(tocar({ acao: "tocar", inicio: 5, fim: 6 }), /Clique uma vez no vídeo/);
});

test("uma fala nova cancela a que esperava o anúncio", async () => {
  const { video, documento, tocar } = paginaFalsa();
  documento.anuncio = true;
  const primeira = tocar({ acao: "tocar", inicio: 5, fim: 6 });
  const segunda = tocar({ acao: "tocar", inicio: 9, fim: 10 });
  documento.anuncio = false;
  assert.equal((await primeira).resultado, "cancelada");
  await esperar(20);
  video.currentTime = 10;
  assert.equal((await segunda).resultado, "fim");
});

test("antes de cada fala, a página é avisada para pôr o áudio original", async () => {
  const { video, documento, tocar } = paginaFalsa();
  let pedidos = 0;
  documento.addEventListener("typelead:audio-original", () => {
    pedidos += 1;
    documento.documentElement.dataset.typeleadAudio = "trocada";
  });
  const tocando = tocar({ acao: "tocar", inicio: 1, fim: 2 });
  await esperar(30);
  video.currentTime = 2;
  await tocando;
  assert.equal(pedidos, 1);
});

test("pedido desconhecido é recusado", async () => {
  const { tocar } = paginaFalsa();
  await assert.rejects(tocar({ acao: "constructor" }), /desconhecido/);
});

// original.js roda no mundo da página, como script comum: carregado num contexto à parte.
function rodarOriginal(faixas, atual) {
  const documento = new EventTarget();
  const escolhida = [];
  documento.documentElement = { dataset: {} };
  documento.getElementById = (id) =>
    id === "movie_player"
      ? {
          getAvailableAudioTracks: () => faixas,
          getAudioTrack: () => atual,
          setAudioTrack: (faixa) => escolhida.push(faixa),
        }
      : null;
  vm.runInNewContext(readFileSync(new URL("original.js", EXTENSAO), "utf8"), { document: documento, atob });
  documento.dispatchEvent(new Event("typelead:audio-original"));
  return { resultado: documento.documentElement.dataset.typeleadAudio, escolhida };
}

// Os ids têm o formato do YouTube: "formato;" e o tipo da faixa em base64.
const idDe = (tipo, idioma) => `251;${Buffer.from(`\n\x05acont\x12${tipo}\n\x04lang\x12${idioma}`).toString("base64url")}`;
const faixa = (tipo, idioma, dublada) => ({ id: idDe(tipo, idioma), xb: { name: idioma, isAutoDubbed: dublada } });
const DUBLADA = faixa("dubbed-auto", "pt-BR", true);
const ORIGINAL = faixa("original", "en-US", false);
// A marca da dublagem enviada pelo autor não foi vista; uma neutra testa o pior caso.
const DO_AUTOR = faixa("alternate", "es", false);

test("a dublagem automática dá lugar ao áudio original", () => {
  const { resultado, escolhida } = rodarOriginal([faixa("dubbed-auto", "de", true), DUBLADA, ORIGINAL], DUBLADA);
  assert.equal(resultado, "trocada");
  assert.deepEqual(escolhida, [ORIGINAL]);
});

test("a dublagem do próprio autor também dá lugar à original", () => {
  const { resultado, escolhida } = rodarOriginal([DO_AUTOR, ORIGINAL], DO_AUTOR);
  assert.equal(resultado, "trocada");
  assert.deepEqual(escolhida, [ORIGINAL]);
});

test("com o áudio original ou uma faixa só, nada muda", () => {
  assert.deepEqual(rodarOriginal([DUBLADA, ORIGINAL], ORIGINAL), { resultado: "original", escolhida: [] });
  assert.deepEqual(rodarOriginal([ORIGINAL], ORIGINAL), { resultado: "unica", escolhida: [] });
});

test("sem o id no formato conhecido, decide pelos dados da faixa", () => {
  const dublada = { id: "x", dados: { isAutoDubbed: true } };
  const original = { id: "y", dados: { isAutoDubbed: false } };
  assert.equal(rodarOriginal([dublada, original], dublada).escolhida[0], original);
});

test("as cópias na extensão são iguais às da prática", () => {
  for (const nome of ["video.js", "medidas.js"]) {
    assert.equal(
      readFileSync(new URL(nome, EXTENSAO), "utf8"),
      readFileSync(new URL(nome, WEB), "utf8"),
      `copie src/typelead/web/js/${nome} para extensao/`,
    );
  }
});

test("o manifesto aponta para arquivos que existem", () => {
  const manifesto = JSON.parse(readFileSync(new URL("manifest.json", EXTENSAO), "utf8"));
  assert.equal(manifesto.manifest_version, 3);
  const arquivos = [
    manifesto.background.service_worker,
    ...manifesto.content_scripts.flatMap((script) => script.js),
    ...manifesto.web_accessible_resources.flatMap((item) => item.resources),
  ];
  for (const arquivo of arquivos) assert.ok(existsSync(new URL(arquivo, EXTENSAO)), arquivo);
});

// Content scripts e o service worker são scripts comuns; os outros, módulos.
const COMUNS = new Set(["pagina.js", "original.js", "fundo.js"]);
for (const nome of readdirSync(EXTENSAO).filter((nome) => nome.endsWith(".js"))) {
  test(`extensao/${nome} não tem erro de sintaxe`, () => {
    const tipo = COMUNS.has(nome) ? "commonjs" : "module";
    const { status, stderr } = spawnSync(process.execPath, [`--input-type=${tipo}`, "--check", "-"], {
      input: readFileSync(new URL(nome, EXTENSAO)),
    });
    assert.equal(status, 0, String(stderr));
  });
}
