// O estado da prática, sem navegador: qual fala, em que velocidade, à mostra ou não.

import { separar } from "./correcao.js";

export const VELOCIDADES = [0.5, 0.75, 1];

export class Pratica {
  #falas;
  #indice = 0;
  #mostrada = false;
  #velocidade = 1;

  /** `indice`: de onde continuar. */
  constructor(falas, indice = 0) {
    if (falas.length === 0) throw new Error("Não há falas para praticar.");
    this.#falas = falas;
    this.#indice = Math.min(Math.max(indice, 0), falas.length - 1);
  }

  get falas() {
    return this.#falas;
  }

  get indice() {
    return this.#indice;
  }

  get fala() {
    return this.#falas[this.#indice];
  }

  get mostrada() {
    return this.#mostrada;
  }

  get velocidade() {
    return this.#velocidade;
  }

  get primeira() {
    return this.#vizinha(-1) === -1;
  }

  get ultima() {
    return this.#vizinha(1) === -1;
  }

  /** A próxima fala nesta direção que não foi marcada com legenda errada; -1 se não há. */
  #vizinha(passo) {
    for (let i = this.#indice + passo; i >= 0 && i < this.#falas.length; i += passo) {
      if (!this.#falas[i].legenda_errada) return i;
    }
    return -1;
  }

  get quantasPalavras() {
    return separar(this.fala.texto).length;
  }

  /** Vai para uma fala, escondendo o texto. Devolve se mudou de lugar. */
  irPara(indice) {
    const destino = Math.min(Math.max(indice, 0), this.#falas.length - 1);
    if (destino === this.#indice) return false;
    this.#indice = destino;
    this.#mostrada = false;
    return true;
  }

  /** Avançar e voltar passam por cima das falas com legenda errada; a fita ainda as alcança. */
  avancar() {
    return !this.ultima && this.irPara(this.#vizinha(1));
  }

  voltar() {
    return !this.primeira && this.irPara(this.#vizinha(-1));
  }

  mostrar(sim = true) {
    this.#mostrada = sim;
  }

  /** Muda um passo: -1 mais devagar, 1 mais rápido. */
  mudarVelocidade(passo) {
    const atual = VELOCIDADES.indexOf(this.#velocidade);
    const novo = Math.min(Math.max(atual + passo, 0), VELOCIDADES.length - 1);
    this.#velocidade = VELOCIDADES[novo];
  }

  definirVelocidade(velocidade) {
    if (VELOCIDADES.includes(velocidade)) this.#velocidade = velocidade;
  }
}

/** Falas acertadas seguidas, de primeira e sem ajuda. */
export class Sequencia {
  #contadas = new Set();
  atual = 0;

  /** Registra uma conferência. Devolve se a sequência cresceu. */
  registrar({ rodada, acertou, comAjuda }) {
    const nova = !this.#contadas.has(rodada);
    this.#contadas.add(rodada);
    if (!acertou) this.atual = 0;
    else if (nova && !comAjuda) {
      this.atual += 1;
      return true;
    }
    return false;
  }
}

const falta = (fala) => !fala.feita && !fala.acertada && !fala.legenda_errada;

/** A próxima fala ainda não feita, dando a volta; -1 se não falta nenhuma. */
export function proximaQueFalta(falas, depoisDe = -1) {
  for (let passo = 1; passo <= falas.length; passo++) {
    const indice = (depoisDe + passo) % falas.length;
    if (falta(falas[indice])) return indice;
  }
  return -1;
}

/** O andamento do vídeo. As falas com legenda errada ficam fora da conta. */
export function andamento(falas) {
  const contadas = falas.filter((fala) => !fala.legenda_errada);
  return {
    total: contadas.length,
    feitas: contadas.filter((fala) => fala.feita || fala.acertada).length,
    acertadas: contadas.filter((fala) => fala.acertada).length,
  };
}

export const ENTRE_AS_FALAS = ["pular", "mostrar"];

/**
 * O trecho do vídeo a tocar para a fala `indice`. Com `entre` em "mostrar" e vindo
 * da fala imediatamente anterior, começa onde ela terminou: a cena sem fala no meio
 * dá o contexto. Num salto, ou ao ouvir de novo (`anterior` igual a `indice`), toca
 * só a fala.
 */
export function trechoParaOuvir(falas, indice, { entre = "pular", anterior } = {}) {
  const { inicio, fim } = falas[indice];
  if (entre !== "mostrar" || anterior !== indice - 1) return { inicio, fim };
  return { inicio: Math.min(inicio, falas[anterior].fim), fim };
}

/** A fala que está no ar neste instante ou, entre duas, a próxima. */
export function falaEm(falas, instante) {
  const achada = falas.findIndex((fala) => fala.fim > instante);
  return achada === -1 ? falas.length - 1 : achada;
}

/** Posição e largura de cada fala na fita, em porcentagem do vídeo, e a altura, pelas palavras. */
export function fita(falas, duracao) {
  const total = duracaoDaFita(falas, duracao);
  const palavras = falas.map(({ texto }) => separar(texto).length);
  const maior = Math.max(...palavras, 1);
  return falas.map(({ inicio, fim }, i) => ({
    esquerda: (100 * inicio) / total,
    largura: (100 * (fim - inicio)) / total,
    altura: 30 + (70 * palavras[i]) / maior,
  }));
}

export function duracaoDaFita(falas, duracao) {
  return Math.max(duracao || 0, falas.at(-1)?.fim ?? 0) || 1;
}

/** 65 vira "1:05" e 3725 vira "1:02:05". */
export function relogio(segundos) {
  const total = Math.max(0, Math.floor(segundos || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
