import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { ateVoltar } from "../src/typelead/web/js/api.js";
import { Fila } from "../src/typelead/web/js/fila.js";

const original = globalThis.fetch;
afterEach(() => (globalThis.fetch = original));

/** O localStorage: só texto, e continua lá quando a página fecha. */
class Aparelho {
  #dados = new Map();
  get length() {
    return this.#dados.size;
  }
  key(i) {
    return [...this.#dados.keys()][i] ?? null;
  }
  getItem(chave) {
    return this.#dados.get(chave) ?? null;
  }
  setItem(chave, valor) {
    this.#dados.set(chave, String(valor));
  }
  removeItem(chave) {
    this.#dados.delete(chave);
  }
}

let typelead;
let aparelho;

// Um typelead que reconhece o pedido repetido, atrás de uma rede que pode falhar.
beforeEach(() => {
  aparelho = new Aparelho();
  typelead = { rede: "boa", salvos: new Map(), chegadas: [], recusar: () => null };
  globalThis.fetch = async (caminho, opcoes = {}) => {
    if (typelead.rede === "caida") throw new TypeError("Failed to fetch");
    if (caminho === "/api/programa") return new Response("{}");
    const { headers, body } = opcoes;
    typelead.chegadas.push({ caminho, atraso: Number(headers.Atraso), pedido: headers["Idempotency-Key"] });
    const recusa = typelead.recusar(caminho);
    if (recusa) return new Response(JSON.stringify({ detail: "Não." }), { status: recusa });
    const chave = headers["Idempotency-Key"];
    if (!typelead.salvos.has(chave)) typelead.salvos.set(chave, JSON.parse(body));
    if (typelead.rede === "perde a resposta") {
      typelead.rede = "boa";
      throw new TypeError("network error");
    }
    return new Response(JSON.stringify({ numero: [...typelead.salvos.keys()].indexOf(chave) + 1 }));
  };
});

const salvos = () => [...typelead.salvos.values()];

test("envia na ordem, devolve a resposta e limpa o aparelho", async () => {
  const fila = new Fila(aparelho);
  const respostas = await Promise.all(["a", "b", "c"].map((letra) => fila.enviar("/salvar", { letra })));
  assert.deepEqual(respostas, [{ numero: 1 }, { numero: 2 }, { numero: 3 }]);
  assert.deepEqual(salvos(), [{ letra: "a" }, { letra: "b" }, { letra: "c" }]);
  assert.equal(aparelho.length, 0);
});

test("o pedido está no aparelho antes de sair", () => {
  typelead.rede = "caida";
  new Fila(aparelho).enviar("/salvar", { letra: "a" });
  // Sem esperar nada: a aba pode morrer já na linha seguinte.
  assert.equal(aparelho.length, 1);
  typelead.rede = "boa";
});

test("a resposta que se perde no caminho não faz salvar duas vezes", async () => {
  typelead.rede = "perde a resposta";
  assert.deepEqual(await new Fila(aparelho).enviar("/salvar", { letra: "a" }), { numero: 1 });
  assert.equal(typelead.chegadas.length, 2);
  assert.equal(typelead.chegadas[0].pedido, typelead.chegadas[1].pedido);
  assert.deepEqual(salvos(), [{ letra: "a" }]);
});

test("o que a aba fechada deixou é salvo pela próxima, na ordem e antes do que é novo", async () => {
  typelead.rede = "caida";
  const espera = ateVoltar(5);
  const fechada = new Fila(aparelho);
  // Mais de nove: em ordem alfabética, "10" viria antes de "9".
  const letras = [..."abcdefghijkl"];
  for (const letra of letras) fechada.enviar("/salvar", { letra });
  const guardado = new Aparelho();
  for (let i = 0; i < aparelho.length; i += 1) guardado.setItem(aparelho.key(i), aparelho.getItem(aparelho.key(i)));
  typelead.rede = "boa";
  await espera;

  const nova = new Fila(guardado);
  const recuperar = nova.recuperar();
  const novo = nova.enviar("/salvar", { letra: "novo" });
  assert.deepEqual(await recuperar, []);
  await novo;
  assert.deepEqual(salvos().map(({ letra }) => letra), [...letras, "novo"]);
  assert.equal(guardado.length, 0);
});

test("duas abas enviando o mesmo: vale uma vez", async () => {
  typelead.rede = "caida";
  const espera = ateVoltar(5);
  const primeira = new Fila(aparelho).enviar("/salvar", { letra: "a" });
  const segunda = new Fila(aparelho).recuperar();
  typelead.rede = "boa";
  await espera;
  assert.deepEqual(await primeira, { numero: 1 });
  assert.deepEqual(await segunda, []);
  assert.deepEqual(salvos(), [{ letra: "a" }]);
});

test("diz há quanto tempo a pessoa respondeu", async (t) => {
  t.mock.method(Date, "now", () => 1_000_000);
  typelead.rede = "caida";
  const espera = ateVoltar(5);
  const pedido = new Fila(aparelho).enviar("/salvar", { letra: "a" });
  Date.now.mock.mockImplementation(() => 1_090_500);
  typelead.rede = "boa";
  await espera;
  await pedido;
  assert.equal(typelead.chegadas.at(-1).atraso, 90.5);
  // O relógio do aparelho foi acertado para trás.
  const outro = new Fila(aparelho).enviar("/salvar", { letra: "b" });
  Date.now.mock.mockImplementation(() => 5);
  await outro;
  assert.equal(typelead.chegadas.at(-1).atraso, 0);
});

test("o recusado sai da fila e não segura os seguintes", async () => {
  typelead.recusar = (caminho) => (caminho === "/errado" ? 404 : null);
  const fila = new Fila(aparelho);
  const errado = assert.rejects(fila.enviar("/errado", {}), /Não\./);
  await fila.enviar("/salvar", { letra: "b" });
  await errado;
  assert.equal(aparelho.length, 0);
});

test("a falha do typelead ao salvar fica guardada para a próxima vez", async () => {
  typelead.recusar = () => 500;
  await assert.rejects(new Fila(aparelho).enviar("/salvar", { letra: "a" }));
  assert.equal(aparelho.length, 1);
  assert.deepEqual(await new Fila(aparelho).recuperar(), ["Não."]);
  typelead.recusar = () => null;
  assert.deepEqual(await new Fila(aparelho).recuperar(), []);
  assert.deepEqual(salvos(), [{ letra: "a" }]);
  assert.equal(aparelho.length, 0);
});

test("sem lugar para guardar, ainda envia", async () => {
  const cheio = new Aparelho();
  cheio.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  assert.deepEqual(await new Fila(cheio).enviar("/salvar", { letra: "a" }), { numero: 1 });
  assert.deepEqual(await new Fila(undefined).enviar("/salvar", { letra: "b" }), { numero: 2 });
  assert.deepEqual(await new Fila(undefined).recuperar(), []);
});

test("não mexe no que não é da fila e joga fora o estragado", async () => {
  aparelho.setItem("modo", "lacunas");
  aparelho.setItem("fila:estragado", "{");
  assert.deepEqual(await new Fila(aparelho).recuperar(), []);
  assert.equal(aparelho.getItem("modo"), "lacunas");
  assert.equal(aparelho.length, 1);
});
