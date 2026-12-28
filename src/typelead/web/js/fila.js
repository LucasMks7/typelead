// O que falta salvar. Cada pedido é escrito no aparelho antes de ser enviado e só sai
// de lá quando o typelead responde: se o celular fechar a aba, o que ficou segue na
// próxima vez que uma página abrir.
//
// Sem ouvir a resposta, não há como saber se o pedido chegou. Por isso ele é repetido,
// com o mesmo identificador, e o typelead reconhece o que já salvou.

import { DESATUALIZADO, insistir, limites, pedir } from "./api.js";

const PREFIXO = "fila:";

export class Fila {
  #guarda;
  #vez = Promise.resolve();
  #numero = 0;

  /** `guarda`: o localStorage, ou algo com os mesmos métodos. */
  constructor(guarda) {
    this.#guarda = guarda;
  }

  /**
   * Guarda o pedido e o envia depois dos que já esperavam, na ordem em que aconteceram.
   * Devolve o que o typelead respondeu; só falha se ele recusar.
   */
  enviar(caminho, dados, metodo = "POST") {
    const item = { caminho, metodo, dados, pedido: crypto.randomUUID(), desde: Date.now() };
    this.#numero += 1;
    // Em ordem alfabética, as chaves ficam na ordem em que foram criadas.
    const chave = `${PREFIXO}${String(item.desde).padStart(15, "0")}:${String(this.#numero).padStart(6, "0")}:${item.pedido}`;
    try {
      this.#guarda.setItem(chave, JSON.stringify(item));
    } catch {
      // Sem espaço ou sem permissão: segue só na memória desta página.
    }
    return this.#depoisDosOutros(() => this.#levar(chave, item));
  }

  /** Envia o que outra página deixou. Devolve os motivos do que foi recusado. */
  async recuperar() {
    const motivos = [];
    const levas = this.#chaves().map((chave) =>
      this.#depoisDosOutros(async () => {
        const item = this.#ler(chave);
        // Outra aba pode ter enviado enquanto este esperava a vez.
        if (item) await this.#levar(chave, item);
      }).catch((erro) => motivos.push(erro.message)),
    );
    await Promise.all(levas);
    return motivos;
  }

  #depoisDosOutros(tarefa) {
    const feita = this.#vez.then(tarefa);
    // Um pedido recusado não segura os seguintes.
    this.#vez = feita.catch(() => {});
    return feita;
  }

  async #levar(chave, { caminho, metodo, dados, pedido, desde }) {
    let guardar = false;
    try {
      return await insistir(() =>
        pedir(caminho, {
          method: metodo,
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": pedido,
            // Há quantos segundos aconteceu, e não a que horas: os relógios podem não bater.
            Atraso: String(Math.max(0, Date.now() - desde) / 1000),
          },
          body: JSON.stringify(dados),
          limite: limites.salvar,
        }),
      );
    } catch (erro) {
      // A culpa não é do pedido: vale tentar de novo na próxima vez.
      guardar = erro.codigo >= 500 || erro.message === DESATUALIZADO;
      throw erro;
    } finally {
      if (!guardar) this.#tirar(chave);
    }
  }

  #chaves() {
    try {
      return Array.from({ length: this.#guarda.length }, (_, i) => this.#guarda.key(i))
        .filter((chave) => chave.startsWith(PREFIXO))
        .sort();
    } catch {
      return [];
    }
  }

  #ler(chave) {
    try {
      const item = JSON.parse(this.#guarda.getItem(chave));
      if (item?.caminho) return item;
    } catch {
      // Estragado: não há o que enviar.
    }
    this.#tirar(chave);
    return null;
  }

  #tirar(chave) {
    try {
      this.#guarda.removeItem(chave);
    } catch {
      // Sem permissão, também não foi guardado.
    }
  }
}
