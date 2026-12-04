// Vídeo do próprio computador: toca na tag <video>, direto do disco. O arquivo não
// é copiado nem enviado; só vai ao servidor se a pessoa pedir a transcrição.

import { PlayerDeVideo } from "./video.js";

const PREFIXO = "pc-";
const PEDACO = 1024 * 1024;

export const ehDoComputador = (id) => typeof id === "string" && id.startsWith(PREFIXO);

/**
 * Identifica o arquivo pelo conteúdo, para retomar o vídeo mesmo com outro nome.
 * Ler gigabytes inteiros levaria minutos; o tamanho, o primeiro e o último MB
 * bastam para separar um vídeo do outro.
 */
export async function identificar(arquivo, sutil = globalThis.crypto.subtle) {
  const tamanho = new TextEncoder().encode(`${arquivo.size}:`);
  const comeco = await arquivo.slice(0, PEDACO).arrayBuffer();
  const fim = await arquivo.slice(Math.max(PEDACO, arquivo.size - PEDACO)).arrayBuffer();
  const juntos = new Uint8Array(tamanho.byteLength + comeco.byteLength + fim.byteLength);
  juntos.set(tamanho, 0);
  juntos.set(new Uint8Array(comeco), tamanho.byteLength);
  juntos.set(new Uint8Array(fim), tamanho.byteLength + comeco.byteLength);
  const resumo = new Uint8Array(await sutil.digest("SHA-256", juntos));
  return PREFIXO + [...resumo.slice(0, 8)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** "Minhas férias.mp4" vira "Minhas férias". */
export function tituloDoArquivo(nome) {
  return nome.replace(/\.[^.]+$/, "") || nome;
}

const ERROS = {
  3: "O navegador não conseguiu decodificar este vídeo.",
  4: "O Chrome não toca este formato. Tente um MP4 (H.264 e AAC) ou WebM.",
};

/** A mesma conversa do Player do YouTube, para a prática não saber a diferença. */
export class PlayerDoArquivo extends PlayerDeVideo {
  #endereco;
  #erro;

  /** `video`: a tag; nos testes, um objeto que se comporta como ela. */
  static async criar(video, arquivo, enderecar = (blob) => URL.createObjectURL(blob)) {
    const player = new PlayerDoArquivo(video);
    player.#endereco = enderecar(arquivo);
    video.preload = "auto";
    video.playsInline = true;
    await new Promise((resolver, rejeitar) => {
      const pronto = () => {
        video.removeEventListener("error", falhou);
        resolver();
      };
      const falhou = () => {
        video.removeEventListener("loadedmetadata", pronto);
        player.#erro = new Error(ERROS[video.error?.code] ?? "Não foi possível abrir este vídeo.");
        player.#erro.definitivo = true;
        rejeitar(player.#erro);
      };
      video.addEventListener("loadedmetadata", pronto, { once: true });
      video.addEventListener("error", falhou, { once: true });
      video.src = player.#endereco;
    });
    return player;
  }

  get impedimento() {
    return this.#erro;
  }

  async tocarFala(inicio, fim, velocidade = 1) {
    if (this.#erro) throw this.#erro;
    return super.tocarFala(inicio, fim, velocidade);
  }

  destruir() {
    this.parar();
    this.video.removeAttribute("src");
    this.video.load?.();
    URL.revokeObjectURL?.(this.#endereco);
  }
}
