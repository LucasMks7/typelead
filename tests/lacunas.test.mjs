import assert from "node:assert/strict";
import { test } from "node:test";

import { Lacunas, escolherOcultas } from "../src/typelead/web/js/lacunas.js";

function com(texto, fala = "Bring two cups.", ocultas) {
  const l = new Lacunas(fala, ocultas);
  l.escrever(texto);
  return l;
}

const desenho = (l, aoVivo) => l.vista(aoVivo).map((p) => (p.colada ? "" : " ") + (p.oculta === null ? p.texto : p.sinais.map((s) => s.sinal).join(""))).join("").trim();
const estados = (l, aoVivo) => l.vista(aoVivo).map((p) => p.sinais.map((s) => s.estado[0]).join("")).join(" ");

test("tudo oculto: um ponto por letra, com a pontuação à mostra", () => {
  assert.equal(desenho(com("")), "••••• ••• ••••.");
  assert.equal(desenho(com("", "Don't, it's a “well-known” fact!")), "•••'•, ••'• • “••••-•••••” ••••!");
});

test("números têm outro sinal, para ninguém escrever por extenso", () => {
  assert.equal(desenho(com("", "I have 50% of 1,000.")), "• •••• ##% •• #,###.");
});

test("as letras tomam o lugar dos pontos", () => {
  assert.equal(desenho(com("br")), "br••• ••• ••••.");
  assert.equal(desenho(com("bring t")), "bring t•• ••••.");
});

test("dois espaços pulam uma palavra", () => {
  assert.equal(desenho(com("bring  cu")), "bring ••• cu••.");
  assert.equal(desenho(com("  cups")), "••••• ••• cups.");
});

test("letra a mais, palavra a mais e pontuação não entram", () => {
  assert.equal(com("bringing twooo cups! please").texto, "bring two cups");
  assert.equal(com("don't", "Don't go").texto, "dont");
  assert.equal(com("bring\ntwo").texto, "bring two");
  assert.equal(com("bring two cups ").texto, "bring two cups");
});

test("arrumar o começo do texto dá o começo do texto arrumado: o cursor não pula", () => {
  const digitado = "bringing  cu!ps more";
  const l = com(digitado);
  for (let n = 0; n <= digitado.length; n++) assert.ok(l.texto.startsWith(l.arrumar(digitado.slice(0, n))), digitado.slice(0, n));
});

test("só as escondidas são digitadas", () => {
  const l = com("two", "Bring two cups.", new Set([1]));
  assert.equal(desenho(l), "Bring two cups.");
  assert.equal(desenho(com("", "Bring two cups.", new Set([1]))), "Bring ••• cups.");
  l.conferir();
  assert.deepEqual(l.resumo, { certas: 1, total: 1, sobras: 0, acertou: true });
});

test("acertou, trocou e deixou em branco", () => {
  const l = com("bring tow");
  l.conferir();
  assert.deepEqual(l.itens.map((i) => i.tipo), ["certa", "trocada", "faltou"]);
  assert.deepEqual(l.resumo, { certas: 1, total: 3, sobras: 0, acertou: false });
  assert.equal(estados(l), "ccccc cee fffff");
});

test("maiúscula e acento não contam, e a letra certa toma a forma da fala", () => {
  const l = com("the cafe", "The café");
  l.conferir();
  assert.ok(l.acertou);
  assert.equal(desenho(l), "The café");
});

test("antes de conferir, nada entrega se a letra está certa", () => {
  const l = com("bring");
  assert.equal(desenho(l), "bring ••• ••••.");
  assert.equal(estados(l).split(" ")[0], "ddddd");
});

test("enquanto digita, a correção é letra a letra", () => {
  assert.equal(estados(com("brxng"), true).split(" ")[0], "ccecc");
});

test("a palavra consertada perde a correção antiga; as outras ficam", () => {
  const l = com("bring tow cups");
  l.conferir();
  l.escrever("bring two cups");
  assert.deepEqual(estados(l).split(" "), ["ccccc", "ddd", "ccccf"]);
  assert.ok(!l.conferida);
  l.conferir();
  assert.ok(l.acertou);
});

test("pular a primeira palavra não é o mesmo que digitá-la", () => {
  const l = com("two", "two two");
  l.conferir();
  l.escrever(" two");
  assert.ok(!l.conferida);
});

test("o cursor: palavra e letra", () => {
  const l = com("bring t");
  assert.deepEqual(l.cursor(0), { palavra: 0, letra: 0 });
  assert.deepEqual(l.cursor(5), { palavra: 0, letra: 5 });
  assert.deepEqual(l.cursor(7), { palavra: 1, letra: 1 });
});

test("ir a uma palavra, já digitada ou não", () => {
  assert.deepEqual(com("bring two").irPara(0), { texto: "bring two", posicao: 5 });
  assert.deepEqual(com("bring").irPara(2), { texto: "bring  ", posicao: 7 });
});

test("espaço anda para a próxima palavra, sem empurrar as seguintes", () => {
  const l = com("bring  cups");
  assert.equal(l.passo("insertText", " ", 5), 1);
  assert.equal(l.passo("insertText", " ", 2), 1);
  assert.equal(l.passo("insertText", " ", 11), null);
  assert.equal(l.passo("insertText", "x", 5), undefined);
});

test("apagar na borda de uma palavra anda, e não junta as duas", () => {
  const l = com("bring  cups");
  assert.equal(l.passo("deleteContentBackward", null, 6), 0);
  assert.equal(l.passo("deleteWordBackward", null, 7), 1);
  assert.equal(l.passo("deleteContentBackward", null, 0), null);
  assert.equal(l.passo("deleteContentBackward", null, 3), undefined);
  assert.equal(l.passo("deleteContentForward", null, 5), null);
  assert.equal(l.passo("deleteContentForward", null, 2), undefined);
});

// O teclado do celular muda o campo sem pedir licença: só se vê como ele ficou.
const receber = (antes, comCursor, fala = "Bring two cups.") => {
  const l = com(antes, fala);
  const { texto, posicao } = l.receber(l.texto, comCursor.replace("|", ""), comCursor.indexOf("|"));
  return `${texto.slice(0, posicao)}|${texto.slice(posicao)}`;
};

test("celular: as letras chegam uma a uma, no meio e no fim", () => {
  assert.equal(receber("", "b|"), "b|");
  assert.equal(receber("bring t", "bring tw|"), "bring tw|");
  assert.equal(receber("brng two", "bri|ng two"), "bri|ng two");
  assert.equal(receber("bring", "bringo|"), "bring|");
});

test("celular: o espaço leva à próxima palavra sem empurrar as outras", () => {
  assert.equal(receber("bring", "bring |"), "bring |");
  assert.equal(receber("bring two cups", "bring | two cups"), "bring two| cups");
  assert.equal(receber("bring two cups", "br |ing two cups"), "bring two| cups");
  assert.equal(receber("bring two cups", "bring two cups |"), "bring two cups|");
});

test("celular: a sugestão do teclado chega com o espaço junto", () => {
  assert.equal(receber("br", "bring |"), "bring |");
  assert.equal(receber("br two cups", "bring | two cups"), "bring two| cups");
});

test("celular: apagar no começo da palavra volta à anterior sem juntar as duas", () => {
  assert.equal(receber("bring two cups", "bring|two cups"), "bring| two cups");
  assert.equal(receber("bring ", "bring|"), "bring| ");
  assert.equal(receber("bring tw", "bring t|"), "bring t|");
});

test("celular: apagar uma palavra inteira deixa as seguintes no lugar", () => {
  assert.equal(receber("bring two cups", "bring| cups"), "bring|  cups");
  assert.equal(receber("bring two cups", "|"), "|  ");
});

test("celular: colar a frase inteira preenche as palavras", () => {
  assert.equal(receber("", "bring two cups|"), "bring two cups|");
  assert.equal(receber("", "bring two cups please|"), "bring two cups|");
});

test("celular: se o teclado troca o que vem depois do cursor, vale o texto como ficou", () => {
  assert.equal(receber("bring two", "bri|ng too"), "bri|ng too");
});

test("o Enter segue os mesmos passos do ditado", () => {
  assert.equal(com("").proximoPasso(false), "repetir");
  assert.equal(com("  ").proximoPasso(false), "repetir");
  assert.equal(com("bring").proximoPasso(false), "conferir");
  assert.equal(com("", "—").proximoPasso(false), "avancar");
  const l = com("bring");
  l.conferir();
  assert.equal(l.proximoPasso(false), "mostrar");
});

test("o sorteio esconde metade, pelo menos uma e nunca todas", () => {
  for (let n = 1; n <= 20; n++) {
    for (let vez = 0; vez < 30; vez++) {
      const ocultas = escolherOcultas(Array(n).fill(1));
      assert.equal(ocultas.size, Math.ceil(n / 2));
      assert.ok([...ocultas].every((i) => i >= 0 && i < n));
      assert.ok(n === 1 || ocultas.size < n);
    }
  }
  assert.equal(escolherOcultas([]).size, 0);
});

test("com pesos iguais, o sorteio não tem preferência por posição", () => {
  const vezes = Array(6).fill(0);
  for (let i = 0; i < 6000; i++) for (const k of escolherOcultas(Array(6).fill(1))) vezes[k] += 1;
  // Esperado: 3000 em cada. O desvio padrão é 39; 250 são mais de seis deles.
  assert.ok(vezes.every((v) => Math.abs(v - 3000) < 250), vezes.join());
});

test("a palavra de peso maior é escondida mais vezes, e a de peso mínimo, quase nunca", () => {
  const vezes = [0, 0, 0, 0];
  for (let i = 0; i < 4000; i++) for (const k of escolherOcultas([0.05, 1, 1, 5])) vezes[k] += 1;
  assert.ok(vezes[3] > 3500, vezes.join());
  assert.ok(vezes[0] < 400 && vezes[0] > 0, vezes.join());
  assert.ok(Math.abs(vezes[1] - vezes[2]) < 250, vezes.join());
});

test("um peso muito baixo ainda completa a metade", () => {
  assert.equal(escolherOcultas([0.025, 0.025, 0.025]).size, 2);
  assert.equal(escolherOcultas([0.025, 0.025], () => 0).size, 1);
});

test("a posição é a da palavra na fala, e não entre as escondidas", () => {
  const l = com("cups", "Bring two cups.", new Set([2]));
  assert.deepEqual(l.corrigirTexto().map((i) => [i.esperada, i.posicao]), [["cups.", 2]]);
});

test("a palavra anulada fica à mostra, mesmo com tudo oculto", () => {
  const l = new Lacunas("Ooooh, bring two cups.", undefined, new Set([0]));
  const vista = l.vista();
  assert.equal(vista[0].oculta, null);
  assert.equal(vista[0].texto, "Ooooh,");
  l.escrever("bring two cups");
  l.conferir();
  assert.ok(l.acertou);
  assert.deepEqual(l.itens.map((item) => item.posicao), [1, 2, 3], "a anulada não vira item");
});

test("anular todas as palavras deixa a fala sem o que digitar", () => {
  assert.ok(new Lacunas("Ooooh!", undefined, new Set([0])).semPalavras);
});

test("anular uma lacuna não mexe nas outras nem no que foi digitado", () => {
  const l = new Lacunas("Oh company ooooh baby", new Set([1, 2, 3]));
  l.escrever("compny ooo bab");
  l.anular(2, true);
  assert.equal(l.estado(2), "anulada");
  assert.equal(l.estado(0), "a-mostra", "a que estava à mostra continua");
  assert.deepEqual(l.partes, ["compny", "bab"], "cada lacuna guarda o seu texto");
  assert.equal(l.vista()[2].anulada, true);
  l.anular(2, false);
  assert.equal(l.estado(2), "oculta");
  assert.deepEqual(l.partes, ["compny", "", "bab"]);
});

test("esconder uma palavra à mostra e mostrar uma escondida", () => {
  const l = new Lacunas("Bring two cups.", new Set([0]));
  l.escrever("brin");
  l.esconder(2, true);
  assert.deepEqual(l.partes, ["brin", ""]);
  l.esconder(0, false);
  assert.deepEqual(l.partes, [""], "a palavra mostrada leva junto o que tinha nela");
  assert.equal(l.estado(0), "a-mostra");
  assert.equal(l.vista()[0].posicao, 0);
});

test("mudar as palavras invalida a correção anterior", () => {
  const l = new Lacunas("Ooooh baby", undefined);
  l.escrever("oh baby");
  l.conferir();
  assert.ok(!l.acertou);
  l.anular(0, true);
  assert.equal(l.itens, null);
  l.escrever("baby");
  l.conferir();
  assert.ok(l.acertou);
});

test("palavra sem letras não pode ser escondida", () => {
  const l = new Lacunas("Rock & roll", new Set());
  l.esconder(1, true);
  assert.equal(l.estado(1), "a-mostra");
  assert.ok(!l.escondivel(1));
});
