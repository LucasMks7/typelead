import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { DESATUALIZADO, ErroDaApi, SemServidor, ateVoltar, conexao, insistir, limites, pedir } from "../src/typelead/web/js/api.js";

const original = globalThis.fetch;
afterEach(() => (globalThis.fetch = original));

const json = (dados, status = 200) => new Response(JSON.stringify(dados), { status });

/** Um servidor que pode ser fechado e aberto. */
function simular(atender = () => json({})) {
  const estado = { aberto: true, pedidos: [] };
  globalThis.fetch = async (caminho) => {
    estado.pedidos.push(caminho);
    if (!estado.aberto) throw new TypeError("Failed to fetch");
    return atender(caminho);
  };
  return estado;
}

function ouvir() {
  const eventos = [];
  const anotar = ({ type }) => eventos.push(type);
  for (const tipo of ["caiu", "voltou"]) conexao.addEventListener(tipo, anotar);
  return { eventos, parar: () => ["caiu", "voltou"].forEach((tipo) => conexao.removeEventListener(tipo, anotar)) };
}

test("devolve o JSON e transforma a recusa em mensagem", async () => {
  simular((caminho) => (caminho === "/certo" ? json({ a: 1 }) : json({ detail: "Link inválido." }, 422)));
  assert.deepEqual(await pedir("/certo"), { a: 1 });
  await assert.rejects(pedir("/errado"), (erro) => erro instanceof ErroDaApi && !(erro instanceof SemServidor) && erro.message === "Link inválido.");
});

test("programa fechado: avisa uma vez que caiu e uma que voltou", async () => {
  const servidor = simular();
  const { eventos, parar } = ouvir();
  servidor.aberto = false;
  const espera = ateVoltar(5);
  await assert.rejects(pedir("/a"), SemServidor);
  await assert.rejects(pedir("/b"), SemServidor);
  assert.deepEqual(eventos, ["caiu"]);
  servidor.aberto = true;
  await espera;
  assert.deepEqual(eventos, ["caiu", "voltou"]);
  parar();
});

test("pedido que falha com o programa aberto não é dado como fechado", async () => {
  simular();
  const { eventos, parar } = ouvir();
  await ateVoltar(5);
  assert.deepEqual(eventos, []);
  parar();
});

test("insistir espera o programa voltar e repete o pedido", async () => {
  const servidor = simular((caminho) => json({ caminho }));
  servidor.aberto = false;
  const espera = ateVoltar(5);
  const pedido = insistir(() => pedir("/salvar"));
  setTimeout(() => (servidor.aberto = true), 30);
  assert.deepEqual(await pedido, { caminho: "/salvar" });
  await espera;
  assert.equal(servidor.pedidos.filter((caminho) => caminho === "/salvar").length, 2);
});

test("no celular, o 502 do Tailscale é o programa fechado, e o pedido espera", async () => {
  const servidor = { aberto: false, salvos: 0 };
  globalThis.fetch = async (caminho) => {
    if (!servidor.aberto) return new Response("", { status: 502 });
    if (caminho === "/salvar") servidor.salvos += 1;
    return json({ caminho });
  };
  const espera = ateVoltar(5);
  const pedido = insistir(() => pedir("/salvar"));
  setTimeout(() => (servidor.aberto = true), 30);
  assert.deepEqual(await pedido, { caminho: "/salvar" });
  await espera;
  assert.equal(servidor.salvos, 1);
});

test("o 502 do próprio typelead traz o motivo e não é repetido", async () => {
  const servidor = simular(() => json({ detail: "O YouTube recusou o pedido." }, 502));
  await assert.rejects(insistir(() => pedir("/api/videos")), (erro) => !(erro instanceof SemServidor) && erro.codigo === 502);
  assert.equal(servidor.pedidos.length, 1);
});

test("insistir não repete o que o programa recusou", async () => {
  const servidor = simular(() => json({ detail: "Não." }, 422));
  await assert.rejects(insistir(() => pedir("/salvar")), /Não\./);
  assert.equal(servidor.pedidos.length, 1);
});

test("endereço que o programa aberto não conhece pede para reiniciá-lo", async () => {
  simular((caminho) => (caminho === "/velho" ? json({ detail: "Not Found" }, 404) : json({ detail: "Method Not Allowed" }, 405)));
  await assert.rejects(pedir("/velho"), (erro) => erro.message === DESATUALIZADO && erro.codigo === 404);
  await assert.rejects(pedir("/metodo"), (erro) => erro.message === DESATUALIZADO);
  simular(() => json({ detail: "Esta fala não está salva." }, 404));
  await assert.rejects(pedir("/fala"), (erro) => erro.message === "Esta fala não está salva.");
});

/** Com o computador desligado, a rede engole o pedido: só o corte dele encerra a espera. */
const pendurar = (_, { signal }) =>
  new Promise((_resolver, rejeitar) => signal.addEventListener("abort", () => rejeitar(signal.reason)));

const DE_FABRICA = { ...limites };
afterEach(() => Object.assign(limites, DE_FABRICA));

test("salvar com o computador desligado é abandonado no limite", async () => {
  Object.assign(limites, { sinal: 10 });
  globalThis.fetch = pendurar;
  const espera = ateVoltar(5);
  await assert.rejects(pedir("/salvar", { limite: 20 }), SemServidor);
  globalThis.fetch = async () => json({});
  await espera;
});

test("um pedido demorado espera enquanto o programa responde", async () => {
  Object.assign(limites, { vigiar: 5, sinal: 10 });
  let perguntas = 0;
  globalThis.fetch = async (caminho) => {
    if (caminho === "/api/programa") return (perguntas += 1) && json({});
    await new Promise((resolver) => setTimeout(resolver, 80));
    return json({ pronto: true });
  };
  assert.deepEqual(await pedir("/demorado"), { pronto: true });
  assert.ok(perguntas >= 2, `perguntou ${perguntas} vezes`);
});

test("um pedido demorado é abandonado quando o programa some", async () => {
  Object.assign(limites, { vigiar: 5, sinal: 10 });
  globalThis.fetch = pendurar;
  const espera = ateVoltar(5);
  await assert.rejects(pedir("/demorado"), SemServidor);
  globalThis.fetch = async () => json({});
  await espera;
});

test("a conexão que cai no meio da resposta não passa por sucesso", async () => {
  globalThis.fetch = async (caminho) => {
    if (caminho === "/api/programa") return json({});
    return new Response(
      new ReadableStream({
        start(corpo) {
          corpo.enqueue(new TextEncoder().encode('{"id":'));
          corpo.error(new TypeError("network error"));
        },
      }),
    );
  };
  await assert.rejects(pedir("/salvar"), SemServidor);
  await ateVoltar(5);
});
