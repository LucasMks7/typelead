// Executa, na página do YouTube, os pedidos que a prática manda pelo painel. Usa a
// própria tag <video> do YouTube, com o mesmo código do vídeo do computador.

import { idDoVideo } from "./endereco.js";
import { PlayerDeVideo } from "./video.js";

const ANUNCIO = "O anúncio do YouTube não acabou. Pule o anúncio ou espere, e ouça de novo.";
const SEM_VIDEO = "O vídeo ainda não apareceu na página do YouTube. Espere carregar e tente de novo.";
const SEM_PERMISSAO =
  "O Chrome não deixou o vídeo tocar sozinho. Clique uma vez no vídeo do YouTube, pause, e ouça de novo.";

// Quanto esperar um anúncio acabar, e de quanto em quanto tempo olhar.
const ESPERA_DO_ANUNCIO = 3 * 60_000;
const OLHAR_A_CADA = 250;

/** `pagina`: o document, o endereço e o relógio; nos testes, objetos falsos. */
export function criarTocador({
  document = globalThis.document,
  endereco = () => globalThis.location.href,
  agora = () => Date.now(),
  esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
} = {}) {
  const pagina = { document, endereco };
  let player;
  // Muda a cada fala pedida: o fim do anúncio só pausa o vídeo se nada foi pedido.
  let pedidos = 0;

  function videoDaPagina() {
    const video = pagina.document.querySelector("#movie_player video.html5-main-video");
    if (!video) throw new Error(SEM_VIDEO);
    // O YouTube troca a tag ao mudar de vídeo sem recarregar a página.
    if (player?.video !== video) {
      player?.parar();
      player = new PlayerDeVideo(video);
    }
    return player;
  }

  // Durante o anúncio, a mesma tag toca o anúncio: pular no tempo pularia nele.
  const temAnuncio = () => Boolean(pagina.document.querySelector("#movie_player.ad-showing"));

  /** O anúncio só acaba tocando; enquanto isso, a fala espera. */
  async function depoisDoAnuncio() {
    const limite = agora() + ESPERA_DO_ANUNCIO;
    while (temAnuncio()) {
      if (agora() > limite) throw new Error(ANUNCIO);
      const tag = pagina.document.querySelector("#movie_player video.html5-main-video");
      if (tag?.paused) {
        // Sem um clique na aba, o Chrome pode recusar: aí o anúncio nunca acabaria.
        const recusa = await Promise.race([
          Promise.resolve(tag.play()).then(() => null, (erro) => erro),
          esperar(OLHAR_A_CADA),
        ]);
        if (recusa?.name === "NotAllowedError") throw new Error(SEM_PERMISSAO);
      } else await esperar(OLHAR_A_CADA);
    }
  }

  /**
   * Pede ao original.js, no mundo da página, o áudio original no lugar da dublagem
   * automática. O evento é atendido na hora; a resposta vem num atributo.
   */
  function audioOriginal() {
    const raiz = pagina.document.documentElement;
    delete raiz.dataset.typeleadAudio;
    pagina.document.dispatchEvent(new CustomEvent("typelead:audio-original"));
    return raiz.dataset.typeleadAudio;
  }

  /** Ao abrir com anúncio: deixa tocar e pausa o vídeo quando ele acabar. */
  async function pausarDepoisDoAnuncio() {
    const antes = pedidos;
    await depoisDoAnuncio().catch(() => {});
    // O YouTube emenda o vídeo no fim do anúncio.
    await esperar(OLHAR_A_CADA);
    if (pedidos === antes) videoDaPagina().parar();
  }

  const acoes = {
    preparar() {
      const atual = videoDaPagina();
      // O YouTube começa a tocar sozinho ao abrir; na prática, só toca o que for pedido.
      const anuncio = temAnuncio();
      if (anuncio) pausarDepoisDoAnuncio().catch(() => {});
      else atual.parar();
      // Durante o anúncio, a duração e o tempo da tag são os do anúncio.
      return { video: idDoVideo(pagina.endereco()), duracao: anuncio ? 0 : atual.duracao, tempo: anuncio ? 0 : atual.tempo };
    },
    async tocar({ inicio, fim, velocidade }) {
      pedidos += 1;
      const vez = pedidos;
      for (let tentativa = 1; ; tentativa += 1) {
        await depoisDoAnuncio();
        if (vez !== pedidos) return { resultado: "cancelada", tempo: videoDaPagina().tempo };
        // A troca de faixa recarrega o som; o pulo da fala vem depois.
        if (audioOriginal() === "trocada") await esperar(OLHAR_A_CADA);
        const atual = videoDaPagina();
        try {
          const resultado = await atual.tocarFala(inicio, fim, velocidade);
          return { resultado, tempo: atual.tempo };
        } catch (erro) {
          if (erro?.name === "NotAllowedError") throw new Error(SEM_PERMISSAO);
          // No fim do anúncio, o YouTube troca a fonte da tag e o play é interrompido.
          if (erro?.name !== "AbortError" || tentativa === 2) throw erro;
          await esperar(OLHAR_A_CADA);
        }
      }
    },
    async pausar() {
      pedidos += 1;
      const atual = videoDaPagina();
      await atual.pausar();
      return { tempo: atual.tempo };
    },
    parar() {
      pedidos += 1;
      player?.parar();
      return {};
    },
    silenciar({ sim }) {
      videoDaPagina().silenciar(Boolean(sim));
      return {};
    },
  };

  return async function atender(pedido) {
    const acao = Object.hasOwn(acoes, pedido?.acao) ? acoes[pedido.acao] : undefined;
    if (!acao) throw new Error(`Pedido desconhecido: ${pedido?.acao}`);
    return acao(pedido);
  };
}

export const atender = typeof document === "undefined" ? undefined : criarTocador();
