// Conversa com o servidor local.

export class ErroDaApi extends Error {
  /** `codigo`: o status HTTP da recusa, quando houve uma. */
  constructor(mensagem, codigo) {
    super(mensagem);
    this.codigo = codigo;
  }
}

/** Ninguém atendeu: o programa foi fechado, quase sempre. */
export class SemServidor extends ErroDaApi {
  constructor() {
    super("O typelead está fechado.");
  }
}

// As recusas do próprio FastAPI, em inglês, quando o endereço não existe. As do
// typelead são em português. Chegando estas, a tela (lida do disco a cada vez) é
// mais nova que o programa aberto, que só carrega o código novo ao reiniciar.
const SEM_ROTA = new Set(["Not Found", "Method Not Allowed"]);
export const DESATUALIZADO =
  "O typelead aberto é de antes desta função. Feche a janela preta do typelead e abra o programa de novo.";

// No celular, quem atende primeiro é o Tailscale. Com o typelead fechado, ele responde
// um destes, sem explicação; as recusas do typelead com os mesmos códigos trazem o motivo.
const SEM_PROGRAMA = new Set([502, 503, 504]);

// Com o computador desligado, a rede não recusa o pedido: ele fica sem resposta. Em
// milissegundos.
export const limites = {
  // Um pedido que pode demorar (o YouTube, uma transcrição) só é abandonado se o
  // programa também parar de responder. A primeira pergunta vem depois disto.
  vigiar: 6000,
  // "O programa está aí?" é respondido na hora.
  sinal: 3000,
  // Salvar é rápido, e repetir não faz mal.
  salvar: 10_000,
};

/** Avisa "caiu" e "voltou". */
export const conexao = new EventTarget();

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

async function responde() {
  try {
    return (await fetch("/api/programa", { signal: AbortSignal.timeout(limites.sinal) })).ok;
  } catch {
    return false;
  }
}

let volta;

/** Espera o programa atender de novo. Todos os que esperam dividem as mesmas tentativas. */
export function ateVoltar(intervalo = 1500) {
  volta ??= (async () => {
    // Um pedido pode falhar com o programa aberto; só o segundo silêncio conta.
    if (!(await responde())) {
      conexao.dispatchEvent(new Event("caiu"));
      do {
        await esperar(intervalo);
        // Aos poucos, mais devagar: pode levar horas, e o celular gasta bateria.
        intervalo = Math.min(intervalo * 1.3, 5000);
      } while (!(await responde()));
      conexao.dispatchEvent(new Event("voltou"));
    }
    volta = undefined;
  })();
  return volta;
}

/** Abandona o pedido quando o programa deixa de responder duas vezes seguidas. */
function vigiar(corte) {
  let silencios = 0;
  let relogio = setTimeout(olhar, limites.vigiar);
  let acabou = false;
  async function olhar() {
    silencios = (await responde()) ? 0 : silencios + 1;
    if (acabou) return;
    if (silencios === 2) corte.abort();
    else relogio = setTimeout(olhar, silencios ? 0 : limites.vigiar);
  }
  return () => {
    acabou = true;
    clearTimeout(relogio);
  };
}

function cortarEm(corte, limite) {
  const relogio = setTimeout(() => corte.abort(), limite);
  return () => clearTimeout(relogio);
}

function lerJson(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/**
 * Faz o pedido e devolve o JSON; transforma a recusa em uma mensagem clara. `limite`: até
 * quando esperar, em milissegundos; sem ele, enquanto o programa der sinal de vida.
 */
export async function pedir(caminho, { limite, ...opcoes } = {}) {
  const corte = new AbortController();
  const parar = limite ? cortarEm(corte, limite) : vigiar(corte);
  let resposta;
  let texto;
  try {
    resposta = await fetch(caminho, { ...opcoes, signal: corte.signal });
    // A conexão também pode cair no meio da resposta, e metade dela não vale.
    texto = await resposta.text();
  } catch {
    ateVoltar();
    throw new SemServidor();
  } finally {
    parar();
  }
  const dados = lerJson(texto);
  if (resposta.ok) return dados;
  const detalhe = typeof dados?.detail === "string" ? dados.detail : null;
  if (!detalhe && SEM_PROGRAMA.has(resposta.status)) {
    ateVoltar();
    throw new SemServidor();
  }
  if (SEM_ROTA.has(detalhe)) throw new ErroDaApi(DESATUALIZADO, resposta.status);
  throw new ErroDaApi(detalhe ?? `O typelead recusou o pedido (código ${resposta.status}).`, resposta.status);
}

export const enviarJson = (caminho, dados, method = "POST") =>
  pedir(caminho, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  });

/** Repete o pedido, quando o programa voltar, até alguém atender. */
export async function insistir(pedido) {
  for (;;) {
    try {
      return await pedido();
    } catch (erro) {
      if (!(erro instanceof SemServidor)) throw erro;
      await ateVoltar();
    }
  }
}

/** Envia a gravação e acompanha a transcrição até o fim. Devolve as falas. */
export async function transcrever({ som, marcas }, aoAvancar = () => {}) {
  const { id } = await enviarJson("/api/transcricoes", { marcas });
  await pedir(`/api/transcricoes/${id}/som`, { method: "PUT", body: som });
  for (;;) {
    const trabalho = await pedir(`/api/transcricoes/${id}`);
    if (trabalho.estado === "pronto") return trabalho.falas;
    if (trabalho.estado === "falhou") throw new ErroDaApi(trabalho.erro);
    aoAvancar(trabalho);
    await esperar(700);
  }
}
