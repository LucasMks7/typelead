// O caderno, sem navegador: ler o que a pessoa escreveu, achar a palavra na frase e
// escolher um trecho da fala.

import { separar } from "./correcao.js";

// Os mesmos limites de caderno.py.
export const TERMO_MAXIMO = 200;
export const SIGNIFICADO_MAXIMO = 500;
export const FRASE_MAXIMA = 2000;
export const PALAVRAS_POR_VEZ = 500;

// "- kettle", "• kettle", "1. kettle": o começo de uma lista colada.
const MARCADOR = /^(?:[-–—*•]\s+|\d+[.)]\s+)/;
// O traço só separa com espaços em volta, para não partir "well-known".
const SEPARADOR = /\t+|\s*=\s*|\s+[-–—]\s+|:\s+/;

/** Uma palavra ou expressão por linha, com ou sem o significado: "kettle = chaleira". */
export function lerPalavras(texto) {
  return texto
    .split("\n")
    .map((linha) => linha.trim().replace(MARCADOR, ""))
    .map((linha) => {
      const separador = SEPARADOR.exec(linha);
      if (!separador) return { termo: linha, significado: "" };
      return {
        termo: linha.slice(0, separador.index).trim(),
        significado: linha.slice(separador.index + separador[0].length).trim(),
      };
    })
    .filter(({ termo }) => /[\p{L}\p{N}]/u.test(termo));
}

// Mais que isto em uma linha costuma ser uma frase, e não uma expressão.
const PALAVRAS_DA_EXPRESSAO = 5;

/**
 * O que veio pelo menu Compartilhar, separado para os campos do caderno. Uma palavra,
 * uma expressão ou uma lista delas vai para as palavras; um texto maior é a frase em
 * que a palavra apareceu, e a pessoa ainda diz qual é.
 */
export function lerCompartilhado(texto) {
  // O Chrome põe entre aspas o trecho selecionado em uma página.
  const linhas = texto
    .trim()
    .replace(/^["“”]+|["“”]+$/g, "")
    .split("\n")
    .map((linha) => linha.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  if (linhas.every((linha) => linha.split(" ").length <= PALAVRAS_DA_EXPRESSAO)) {
    return { palavras: linhas.join("\n"), frase: "" };
  }
  return { palavras: "", frase: linhas.join(" ").slice(0, FRASE_MAXIMA) };
}

/**
 * O trecho da fala depois de um toque em uma palavra: a primeira e a última, pela
 * posição, ou null. Um toque escolhe a palavra; outro, fora dela, leva o trecho até lá,
 * como em "give up on"; dentro de um trecho, recomeça; na única escolhida, desfaz.
 */
export function tocarNaPalavra(trecho, posicao) {
  if (!trecho) return [posicao, posicao];
  const [de, ate] = trecho;
  if (posicao < de || posicao > ate) return [Math.min(de, posicao), Math.max(ate, posicao)];
  return de === ate ? null : [posicao, posicao];
}

// As mesmas de PONTAS, em caderno.py.
const PONTAS = /^[\s.,;:!?…"“”()[\]]+|[\s.,;:!?…"“”()[\]]+$/g;

/** As palavras do trecho, como estão na fala, sem a pontuação das pontas. */
export function textoDoTrecho(fala, [de, ate]) {
  return separar(fala)
    .slice(de, ate + 1)
    .map(({ texto, colada }, i) => (i === 0 || colada ? texto : ` ${texto}`))
    .join("")
    .replace(PONTAS, "");
}

/** O que impede de guardar, em uma frase, ou nada. */
export function impedimento(palavras) {
  if (palavras.length === 0) return "Escreva a palavra em inglês.";
  if (palavras.length > PALAVRAS_POR_VEZ) return `São ${palavras.length} palavras; cabem ${PALAVRAS_POR_VEZ} por vez.`;
  const longa = palavras.find(({ termo, significado }) => termo.length > TERMO_MAXIMO || significado.length > SIGNIFICADO_MAXIMO);
  return longa ? `Longa demais para o caderno: “${longa.termo.slice(0, 40)}…”` : "";
}

const comparavel = (texto) => texto.replaceAll("’", "'").toLowerCase();

/** A frase em três partes, com a palavra no meio; inteira na primeira se ela não aparece. */
export function partir(frase, termo) {
  const inicio = comparavel(frase).indexOf(comparavel(termo));
  if (inicio === -1) return [frase, "", ""];
  const fim = inicio + termo.length;
  return [frase.slice(0, inicio), frase.slice(inicio, fim), frase.slice(fim)];
}

const lista = (termos) => termos.map((termo) => `“${termo}”`).join(", ");

/** O que aconteceu com cada uma, para a pessoa. */
export function contar({ novas, voltaram, somadas, repetidas }) {
  const partes = [];
  if (novas.length === 1) partes.push(`${lista(novas)} está no caderno.`);
  if (novas.length > 1) partes.push(`${novas.length} palavras guardadas.`);
  if (voltaram.length > 0) partes.push(`${lista(voltaram)}: de volta do arquivo.`);
  if (somadas.length > 0) partes.push(`${lista(somadas)}: já no caderno, agora com o que você acrescentou.`);
  if (repetidas.length > 0) partes.push(`${lista(repetidas)}: já no caderno.`);
  return partes.join(" ");
}
