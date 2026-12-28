import assert from "node:assert/strict";
import { test } from "node:test";

import { contar, impedimento, lerPalavras, partir } from "../src/typelead/web/js/anotacoes.js";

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
