// O caderno, sem navegador: ler o que a pessoa escreveu e achar a palavra na frase.

// Os mesmos limites de caderno.py.
export const TERMO_MAXIMO = 200;
export const SIGNIFICADO_MAXIMO = 500;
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
