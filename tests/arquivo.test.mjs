import assert from "node:assert/strict";
import { test } from "node:test";

import { PlayerDoArquivo, ehDoComputador, identificar, tituloDoArquivo } from "../src/typelead/web/js/arquivo.js";

/** Faz as vezes da tag <video>: o teste decide quando o tempo anda. */
class VideoFalso extends EventTarget {
  currentTime = 0;
  duration = 30;
  playbackRate = 1;
  muted = false;
  paused = true;
  error = null;

  set src(valor) {
    this.endereco = valor;
    queueMicrotask(() => this.dispatchEvent(new Event(this.quebrado ? "error" : "loadedmetadata")));
  }

  play() {
    this.paused = false;
    return Promise.resolve();
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }

  removeAttribute() {}
}

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

async function criar(video = new VideoFalso()) {
  return { video, player: await PlayerDoArquivo.criar(video, new Blob(["x"]), () => "blob:teste") };
}

test("o identificador vem do conteúdo, não do nome", async () => {
  const a = await identificar(new File(["o mesmo vídeo"], "ferias.mp4"));
  const b = await identificar(new File(["o mesmo vídeo"], "outro nome.mp4"));
  const c = await identificar(new File(["outro vídeo!!"], "ferias.mp4"));
  assert.match(a, /^pc-[0-9a-f]{16}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(ehDoComputador(a));
  assert.ok(!ehDoComputador("aqz-KE-bpKQ"));
});

test("o identificador olha o fim do arquivo, e não só o começo", async () => {
  const comeco = "x".repeat(2 * 1024 * 1024);
  const a = await identificar(new File([comeco, "fim A"], "a.mp4"));
  const b = await identificar(new File([comeco, "fim B"], "b.mp4"));
  assert.notEqual(a, b);
});

test("o título é o nome sem a extensão", () => {
  assert.equal(tituloDoArquivo("Minhas férias.2024.mp4"), "Minhas férias.2024");
  assert.equal(tituloDoArquivo("sem extensao"), "sem extensao");
});

test("toca a fala desde o início e para no fim", async () => {
  const { video, player } = await criar();
  const tocando = player.tocarFala(5, 6, 0.75);
  assert.equal(video.currentTime, 5);
  assert.equal(video.playbackRate, 0.75);
  assert.equal(video.paused, false);
  video.currentTime = 6.01;
  assert.equal(await tocando, "fim");
  assert.equal(video.paused, true);
});

test("a pausa da própria pessoa encerra como pausada", async () => {
  const { video, player } = await criar();
  const tocando = player.tocarFala(5, 9);
  video.pause();
  assert.equal(await tocando, "pausada");
});

test("pedir outra fala cancela a anterior", async () => {
  const { video, player } = await criar();
  const primeira = player.tocarFala(5, 9);
  const segunda = player.tocarFala(10, 11);
  assert.equal(await primeira, "cancelada");
  video.currentTime = 11;
  assert.equal(await segunda, "fim");
});

test("o fim do vídeo também encerra", async () => {
  const { video, player } = await criar();
  const tocando = player.tocarFala(28, 40);
  await esperar(20);
  video.dispatchEvent(new Event("ended"));
  assert.equal(await tocando, "fim");
});

test("formato que o navegador não toca vira um erro claro", async () => {
  const video = new VideoFalso();
  video.quebrado = true;
  video.error = { code: 4 };
  await assert.rejects(PlayerDoArquivo.criar(video, new Blob(["x"]), () => "blob:teste"), /formato/);
});

test("duração e silêncio", async () => {
  const { video, player } = await criar();
  assert.equal(player.duracao, 30);
  player.silenciar(true);
  assert.equal(video.muted, true);
  video.duration = Number.NaN;
  assert.equal(player.duracao, 0);
});
