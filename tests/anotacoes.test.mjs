import assert from "node:assert/strict";
import { test } from "node:test";

import {
  FRASE_MAXIMA,
  contar,
  impedimento,
  lerCompartilhado,
  lerPalavras,
  partir,
  textoDoTrecho,
  tocarNaPalavra,
} from "../src/typelead/web/js/anotacoes.js";

const so = (termo, significado = "") => ({ termo, significado });

test("uma por linha, com ou sem o significado", () => {
  assert.deepEqual(lerPalavras("give up on\n\n  kettle = chaleira \nteapot - bule\ncup: xícara\nspoon\tcolher"), [
    so("give up on"),
    so("kettle", "chaleira"),
    so("teapot", "bule"),
    so("cup", "xícara"),
    so("spoon", "colher"),
  ]);
});

test("o hífen de dentro da palavra não separa", () => {
  assert.deepEqual(lerPalavras("well-known\nmother-in-law – sogra"), [so("well-known"), so("mother-in-law", "sogra")]);
});

test("o significado pode ter outro separador dentro", () => {
  assert.deepEqual(lerPalavras("kettle = chaleira - de fogão"), [so("kettle", "chaleira - de fogão")]);
});

test("lista colada: sem os marcadores e sem as linhas só de pontuação", () => {
  assert.deepEqual(lerPalavras("- kettle\n• cup\n2) spoon\n10. fork\n---\n…"), [so("kettle"), so("cup"), so("spoon"), so("fork")]);
});

test("a vírgula faz parte da expressão", () => {
  assert.deepEqual(lerPalavras("no pain, no gain"), [so("no pain, no gain")]);
});

test("o que impede de guardar", () => {
  assert.equal(impedimento([so("kettle")]), "");
  assert.match(impedimento([]), /Escreva/);
  assert.match(impedimento([so("a".repeat(201))]), /Longa demais/);
  assert.match(impedimento(Array(501).fill(so("a"))), /501/);
});

test("acha a palavra na frase, com qualquer apóstrofo e maiúscula", () => {
  assert.deepEqual(partir("Don’t give up now.", "give up"), ["Don’t ", "give up", " now."]);
  assert.deepEqual(partir("Don’t go.", "don't"), ["", "Don’t", " go."]);
  assert.deepEqual(partir("He gave up.", "give up"), ["He gave up.", "", ""]);
});

test("conta o que aconteceu com cada uma", () => {
  const nada = { novas: [], voltaram: [], somadas: [], repetidas: [] };
  assert.equal(contar({ ...nada, novas: ["kettle"] }), "“kettle” está no caderno.");
  assert.equal(contar({ ...nada, novas: ["a", "b"], voltaram: ["c"] }), "2 palavras guardadas. “c”: de volta do arquivo.");
  assert.equal(contar({ ...nada, repetidas: ["kettle"] }), "“kettle”: já no caderno.");
  assert.match(contar({ ...nada, somadas: ["kettle"] }), /acrescentou/);
});

test("compartilhado: uma palavra, uma expressão ou uma lista", () => {
  assert.deepEqual(lerCompartilhado("kettle"), { palavras: "kettle", frase: "" });
  // Como o Chrome manda o que foi selecionado em uma página, já sem o endereço.
  assert.deepEqual(lerCompartilhado('"give  up on"\n '), { palavras: "give up on", frase: "" });
  assert.deepEqual(lerCompartilhado("kettle = chaleira\n\ncup"), { palavras: "kettle = chaleira\ncup", frase: "" });
  assert.deepEqual(lerCompartilhado(""), { palavras: "", frase: "" });
});

test("compartilhado: a frase inteira espera a pessoa dizer a palavra", () => {
  const frase = "I can’t put up with it anymore.";
  assert.deepEqual(lerCompartilhado(`“${frase}”`), { palavras: "", frase });
  // Uma frase quebrada em linhas curtas parece uma lista: vai para as palavras, à vista.
  assert.equal(lerCompartilhado("I can’t put up\nwith it anymore.").palavras, "I can’t put up\nwith it anymore.");
  assert.equal(lerCompartilhado("very ".repeat(900)).frase.length, FRASE_MAXIMA);
});

test("tocar nas palavras da fala", () => {
  assert.deepEqual(tocarNaPalavra(null, 3), [3, 3]);
  assert.deepEqual(tocarNaPalavra([3, 3], 5), [3, 5]);
  assert.deepEqual(tocarNaPalavra([3, 3], 1), [1, 3]);
  assert.deepEqual(tocarNaPalavra([3, 4], 5), [3, 5]);
  assert.deepEqual(tocarNaPalavra([3, 5], 4), [4, 4]);
  assert.equal(tocarNaPalavra([3, 3], 3), null);
});

test("o texto do trecho, sem a pontuação das pontas", () => {
  const fala = "“Don’t give up on me!”, he said. 50% off";
  assert.equal(textoDoTrecho(fala, [0, 0]), "Don’t");
  assert.equal(textoDoTrecho(fala, [1, 3]), "give up on");
  assert.equal(textoDoTrecho(fala, [4, 5]), "me!”, he");
  assert.equal(textoDoTrecho(fala, [7, 8]), "50%");
});
