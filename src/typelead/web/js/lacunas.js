// A fala com palavras escondidas, um ponto por letra. Puro, sem navegador.
//
// O que a pessoa digita é um texto comum: o espaço passa para a próxima palavra
// escondida, e dois espaços pulam uma. Cada pedaço entre espaços preenche uma palavra.

import { separar } from "./correcao.js";
import { Resposta } from "./ditado.js";

const LETRA = /[\p{L}\p{N}]/u;
const NUMERO = /\p{N}/u;

const letrasDe = (texto) => [...texto].filter((sinal) => LETRA.test(sinal));

const simples = (letra) => letra.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Escolhe quais palavras esconder: metade, nunca nenhuma nem, se puder, todas. Quanto
 * maior o peso, maior a chance; nenhuma é certa, para a mesma fala variar.
 */
export function escolherOcultas(pesos, sorteio = Math.random) {
  // Sorteio ponderado sem reposição, de Efraimidis e Spirakis: cada palavra recebe uma
  // nota ao acaso, que o peso empurra para perto de 1, e as maiores ficam.
  const notas = pesos.map((peso, i) => ({ i, nota: sorteio() ** (1 / peso) }));
  notas.sort((a, b) => b.nota - a.nota);
  return new Set(notas.slice(0, Math.ceil(pesos.length / 2)).map(({ i }) => i));
}

export class Lacunas extends Resposta {
  #palavras;
  #ocultas;

  /**
   * `ocultas`: quais palavras esconder, pela ordem na fala. Sem ele, todas.
   * `anuladas`: as que a pessoa tirou da conta; ficam sempre à mostra.
   */
  constructor(fala, ocultas, anuladas = new Set()) {
    super(fala, anuladas);
    this.#palavras = separar(fala.normalize("NFC")).map(({ texto, colada }, i) => ({
      texto,
      posicao: i,
      colada,
      letras: letrasDe(texto),
      oculta: (!ocultas || ocultas.has(i)) && !anuladas.has(i),
    }));
    // "&" e "%" não têm letra para digitar.
    for (const palavra of this.#palavras) palavra.oculta &&= palavra.letras.length > 0;
    this.#ocultas = this.#palavras.filter((palavra) => palavra.oculta);
  }

  /** "oculta", "a-mostra" ou "anulada". */
  estado(posicao) {
    if (this.anuladas.has(posicao)) return "anulada";
    return this.#palavras[posicao]?.oculta ? "oculta" : "a-mostra";
  }

  /** Dá para esconder? Sem letras ("&"), não há o que digitar. */
  escondivel(posicao) {
    return (this.#palavras[posicao]?.letras.length ?? 0) > 0;
  }

  /**
   * Esconde ou mostra uma palavra, sem mexer nas outras: o que já foi digitado em
   * cada lacuna continua nela.
   */
  esconder(posicao, sim) {
    const palavra = this.#palavras[posicao];
    if (!palavra || (sim && !this.escondivel(posicao))) return;
    this.#mudar(() => {
      palavra.oculta = sim;
    });
  }

  /** Anulada, a palavra fica à mostra; ao desfazer, volta a ser lacuna. */
  anular(posicao, sim) {
    const palavra = this.#palavras[posicao];
    if (!palavra) return;
    this.#mudar(() => {
      super.anular(posicao, sim);
      palavra.oculta = !sim && this.escondivel(posicao);
    });
  }

  #mudar(mudanca) {
    const antes = new Map(this.#ocultas.map((palavra, i) => [palavra.posicao, this.partes[i]]));
    mudanca();
    this.#ocultas = this.#palavras.filter((palavra) => palavra.oculta);
    const texto = this.#ocultas.map((palavra) => antes.get(palavra.posicao) ?? "").join(" ").trimEnd();
    super.escrever(texto);
    this.descorrigir();
  }

  get semPalavras() {
    return this.#ocultas.length === 0;
  }

  /** O que foi digitado em cada palavra escondida. */
  get partes() {
    const partes = this.texto.split(" ");
    return this.#ocultas.map((_, i) => partes[i] ?? "");
  }

  /** Tira o que não cabe: letras a mais, palavras a mais e a pontuação, já à mostra. */
  arrumar(texto) {
    return texto
      .normalize("NFC")
      .replace(/\s/gu, " ")
      .split(" ")
      .slice(0, this.#ocultas.length)
      .map((parte, i) => letrasDe(parte).slice(0, this.#ocultas[i].letras.length).join(""))
      .join(" ");
  }

  /**
   * O texto e o cursor depois de uma digitação, sem que as outras palavras mudem de
   * lugar: um espaço leva à próxima, e apagar um espaço volta à anterior. É a mesma
   * regra de `passo`, para quando o teclado não deixa impedir a tecla.
   */
  receber(antes, bruto, cursor) {
    const texto = bruto.replace(/\s/gu, " ");
    const ateOCursor = texto.slice(0, cursor);
    const depois = texto.slice(cursor);
    // Mudou também depois do cursor: não há como saber o que era de quem.
    if (!antes.endsWith(depois)) return { texto: this.arrumar(texto), posicao: this.arrumar(ateOCursor).length };

    const novas = ateOCursor.split(" ");
    const partes = antes.split(" ");
    const origem = antes.slice(0, antes.length - depois.length).split(" ").length - 1;
    const destino = novas.length - 1;
    // O fim da palavra em que o cursor estava.
    const [resto] = depois.split(" ");
    for (let i = 0; i <= Math.max(origem, destino); i++) {
      if (i < origem) partes[i] = novas[i] ?? "";
      else if (i === origem) partes[i] = (novas[i] ?? "") + resto;
      // Adiante, o que já estava escrito só dá lugar a outra palavra.
      else partes[i] = novas[i] || (partes[i] ?? "");
    }
    const ate = Math.min(destino, this.#ocultas.length - 1);
    const naPalavra = destino === origem ? novas[destino] : partes[ate];
    return {
      texto: this.arrumar(partes.join(" ")),
      posicao: this.arrumar([...partes.slice(0, ate), naPalavra].join(" ")).length,
    };
  }

  corrigirTexto() {
    return this.#ocultas.map(({ texto, letras, posicao }, i) => {
      const digitada = this.partes[i];
      const digitadas = [...digitada];
      const certa = digitadas.length === letras.length && letras.every((l, k) => simples(l) === simples(digitadas[k]));
      return { tipo: certa ? "certa" : digitada ? "trocada" : "faltou", esperada: texto, digitada, posicao, palavras: 1 };
    });
  }

  /** Em que palavra escondida e em que letra dela está esta posição do texto. */
  cursor(posicao) {
    const antes = this.texto.slice(0, posicao).split(" ");
    return { palavra: antes.length - 1, letra: [...antes.at(-1)].length };
  }

  /** O texto e a posição para continuar a digitar em uma palavra escondida. */
  irPara(palavra) {
    const partes = this.texto.split(" ");
    while (partes.length <= palavra) partes.push("");
    return { texto: partes.join(" "), posicao: partes.slice(0, palavra + 1).join(" ").length };
  }

  /**
   * Espaço e apagar nas bordas de uma palavra andam entre elas. Como texto comum,
   * criariam ou tirariam uma separação, e as palavras seguintes mudariam de lugar.
   * Devolve a palavra para onde ir; null, se não há o que fazer; undefined, se é
   * uma digitação comum.
   */
  passo(tipo, dado, posicao) {
    const { palavra, letra } = this.cursor(posicao);
    if (tipo === "insertText" && dado === " ") return palavra + 1 < this.#ocultas.length ? palavra + 1 : null;
    if (tipo.startsWith("delete") && tipo.endsWith("Backward") && letra === 0) return palavra > 0 ? palavra - 1 : null;
    const fim = [...(this.partes[palavra] ?? "")].length;
    if (tipo.startsWith("delete") && tipo.endsWith("Forward") && letra >= fim) return null;
    return undefined;
  }

  /**
   * O que desenhar: por palavra, seus sinais. A pontuação aparece sempre. Com
   * `aoVivo`, cada letra é corrigida na hora; sem ele, só depois de conferir, e a
   * palavra mexida desde então volta a ficar sem correção.
   */
  vista(aoVivo = false) {
    const { partes, itens } = this;
    let oculta = -1;
    return this.#palavras.map((palavra) => {
      const { posicao } = palavra;
      const anulada = this.anuladas.has(posicao);
      if (!palavra.oculta) return { oculta: null, posicao, anulada, texto: palavra.texto, colada: palavra.colada, sinais: [] };
      oculta += 1;
      const digitadas = [...partes[oculta]];
      const conferida = itens?.[oculta].digitada === partes[oculta];
      let k = -1;
      const sinais = [...palavra.texto].map((sinal) => {
        if (!LETRA.test(sinal)) return { sinal, estado: "fixo" };
        k += 1;
        const digitada = digitadas[k];
        if (digitada === undefined) return { sinal: NUMERO.test(sinal) ? "#" : "•", estado: conferida ? "faltou" : "vazia" };
        if (!aoVivo && !conferida) return { sinal: digitada, estado: "digitada" };
        // A letra certa toma a forma da fala: a maiúscula e o acento.
        return simples(digitada) === simples(sinal) ? { sinal, estado: "certa" } : { sinal: digitada, estado: "errada" };
      });
      return { oculta, posicao, texto: palavra.texto, colada: palavra.colada, sinais, letras: palavra.letras.length, tipo: conferida ? itens[oculta].tipo : null };
    });
  }
}
