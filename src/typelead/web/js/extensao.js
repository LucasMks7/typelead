// Dentro do painel da extensão do Chrome, a prática fica num iframe ao lado da
// página do YouTube, e o vídeo toca lá. Este player só manda pedidos: o painel os
// repassa à página, onde extensao/tocador.js controla a tag <video> do YouTube.

const ESPERA_DO_PAINEL = 5000;

// Um contador só para a página: dois players nunca esperam pelo mesmo número.
let ultimoNumero = 0;

/** A página foi aberta pelo painel da extensão? */
export function naExtensao(janela = globalThis.window) {
  return new URLSearchParams(janela.location.search).has("extensao") && janela.parent !== janela;
}

/** O endereço do painel é o da extensão; outra origem não fala com a prática. */
const doPainel = (origem) => typeof origem === "string" && origem.startsWith("chrome-extension://");

export class ErroDaExtensao extends Error {
  constructor(mensagem, nome) {
    super(mensagem);
    this.name = nome ?? "ErroDaExtensao";
  }
}

/** A mesma conversa do Player do YouTube, para a prática não saber a diferença. */
export class PlayerDaExtensao {
  #painel;
  #ouvido;
  #ouvinte;
  #pendentes = new Map();
  #duracao = 0;
  #tempo = 0;
  #tocando;
  #relogio;

  /**
   * `painel`: a janela que recebe os pedidos; `ouvido`: onde chegam as respostas.
   * Nos testes, objetos falsos; `relogio` devolve milissegundos.
   */
  static async criar(video, { painel = globalThis.window.parent, ouvido = globalThis.window, relogio = () => performance.now() } = {}) {
    const player = new PlayerDaExtensao();
    player.#painel = painel;
    player.#ouvido = ouvido;
    player.#relogio = relogio;
    player.#ouvinte = (evento) => player.#receber(evento);
    ouvido.addEventListener("message", player.#ouvinte);
    try {
      const estado = await player.#pedir({ acao: "preparar" }, ESPERA_DO_PAINEL);
      if (estado.video !== video) {
        throw new ErroDaExtensao("A aba do YouTube mudou de vídeo. Feche e abra o painel de novo.");
      }
      player.#duracao = estado.duracao || 0;
      player.#tempo = estado.tempo || 0;
    } catch (erro) {
      player.destruir();
      throw erro;
    }
    return player;
  }

  /** Enquanto a fala toca, estima o tempo, para a agulha andar sem um pedido por quadro. */
  get tempo() {
    const tocando = this.#tocando;
    if (!tocando) return this.#tempo;
    const passado = ((this.#relogio() - tocando.desde) / 1000) * tocando.velocidade;
    return Math.min(tocando.fim, tocando.inicio + passado);
  }

  get duracao() {
    return this.#duracao;
  }

  // O vídeo toca no próprio YouTube: o dono não tem como proibir.
  get impedimento() {
    return undefined;
  }

  silenciar(sim) {
    this.#pedir({ acao: "silenciar", sim }).catch(() => {});
  }

  /** Devolve "fim", "pausada" ou "cancelada", como os outros players. */
  async tocarFala(inicio, fim, velocidade = 1) {
    const tocando = { inicio, fim, velocidade, desde: this.#relogio() };
    this.#tocando = tocando;
    try {
      const { resultado, tempo } = await this.#pedir({ acao: "tocar", inicio, fim, velocidade });
      if (this.#tocando === tocando) this.#tempo = tempo;
      return resultado;
    } finally {
      if (this.#tocando === tocando) this.#tocando = undefined;
    }
  }

  async pausar() {
    const { tempo } = await this.#pedir({ acao: "pausar" });
    this.#tocando = undefined;
    this.#tempo = tempo;
  }

  destruir() {
    this.#tocando = undefined;
    this.#pedir({ acao: "parar" }).catch(() => {});
    this.#ouvido.removeEventListener("message", this.#ouvinte);
    for (const { rejeitar } of this.#pendentes.values()) rejeitar(new ErroDaExtensao("O painel foi fechado."));
    this.#pendentes.clear();
  }

  #pedir(pedido, espera) {
    ultimoNumero += 1;
    const numero = ultimoNumero;
    return new Promise((resolver, rejeitar) => {
      const pendente = { resolver, rejeitar };
      if (espera) {
        pendente.prazo = setTimeout(() => {
          this.#pendentes.delete(numero);
          rejeitar(new ErroDaExtensao("A extensão do typelead não respondeu. Recarregue a página do YouTube."));
        }, espera);
      }
      this.#pendentes.set(numero, pendente);
      // O endereço do painel muda de um computador para outro (o id da extensão).
      // Os pedidos não levam nada pessoal; as respostas é que são conferidas.
      this.#painel.postMessage({ typelead: 1, numero, ...pedido }, "*");
    });
  }

  #receber(evento) {
    if (evento.source !== this.#painel || !doPainel(evento.origin)) return;
    const { typelead, numero, resposta, erro } = evento.data ?? {};
    const pendente = typelead === 1 && this.#pendentes.get(numero);
    if (!pendente) return;
    this.#pendentes.delete(numero);
    clearTimeout(pendente.prazo);
    if (erro) pendente.rejeitar(new ErroDaExtensao(erro.mensagem, erro.nome));
    else pendente.resolver(resposta ?? {});
  }
}
