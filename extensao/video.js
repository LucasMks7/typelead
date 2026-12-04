// Toca uma fala numa tag <video> que já existe. Serve ao vídeo do computador e,
// pela extensão, ao vídeo da própria página do YouTube (extensao/ tem uma cópia
// deste arquivo e de medidas.js; um teste confere que são iguais).

import { deveParar } from "./medidas.js";

export class PlayerDeVideo {
  #video;
  #vez = 0;

  /** `video`: a tag; nos testes, um objeto que se comporta como ela. */
  constructor(video) {
    this.#video = video;
  }

  get video() {
    return this.#video;
  }

  get tempo() {
    return this.#video.currentTime;
  }

  get duracao() {
    return Number.isFinite(this.#video.duration) ? this.#video.duration : 0;
  }

  silenciar(sim) {
    this.#video.muted = sim;
  }

  /**
   * Toca uma fala e para no fim dela. Chamar de novo cancela a anterior. Devolve
   * "fim", "pausada" ou "cancelada", como o Player do YouTube.
   */
  async tocarFala(inicio, fim, velocidade = 1) {
    this.#vez += 1;
    const vez = this.#vez;
    const video = this.#video;
    video.playbackRate = velocidade;
    video.currentTime = inicio;
    // Aqui não há atraso de rede: o tempo muda na hora, e a pausa também.
    return new Promise((resolver, rejeitar) => {
      let parando = false;
      const encerrar = (acao, valor) => {
        clearInterval(relogio);
        video.removeEventListener("pause", pausou);
        video.removeEventListener("ended", acabou);
        acao(valor);
      };
      const pausou = () => !parando && encerrar(resolver, "pausada");
      const acabou = () => encerrar(resolver, "fim");
      const relogio = setInterval(() => {
        if (vez !== this.#vez) return encerrar(resolver, "cancelada");
        if (!deveParar(video.currentTime, fim)) return undefined;
        parando = true;
        video.pause();
        return encerrar(resolver, "fim");
      }, 10);
      video.addEventListener("pause", pausou);
      video.addEventListener("ended", acabou);
      Promise.resolve(video.play()).catch((erro) => {
        // Outra fala pedida no meio: o play antigo é interrompido, e tudo bem.
        if (vez === this.#vez) encerrar(rejeitar, erro);
      });
    });
  }

  async pausar() {
    this.#video.pause();
  }

  /** Cancela a fala em andamento, se houver, e para o vídeo. */
  parar() {
    this.#vez += 1;
    this.#video.pause();
  }
}
