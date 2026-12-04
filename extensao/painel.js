// O painel lateral: mostra a prática do typelead (servida pelo programa, no próprio
// computador) e leva os pedidos dela à página do YouTube desta aba.

import { idDoVideo } from "./endereco.js";

const SERVIDOR = "http://localhost:8765";
const aba = Number(new URLSearchParams(location.search).get("aba"));
const quadro = document.getElementById("quadro");
let aberto = null;

function recado(texto, comBotao = false) {
  document.getElementById("texto").textContent = texto;
  document.getElementById("tentar").hidden = !comBotao;
  document.getElementById("recado").hidden = false;
  quadro.hidden = true;
}

/** O programa está aberto? Sem permissão para ler a resposta, basta ela chegar. */
async function servidorAberto() {
  try {
    await fetch(`${SERVIDOR}/api/resumo`, { mode: "no-cors", cache: "no-store" });
    return true;
  } catch {
    return false;
  }
}

async function mostrar(endereco) {
  const video = idDoVideo(endereco);
  if (!video) {
    aberto = null;
    quadro.removeAttribute("src");
    return recado("Abra um vídeo do YouTube nesta aba para praticar com ele.");
  }
  if (video === aberto && !quadro.hidden) return undefined;
  if (!(await servidorAberto())) {
    aberto = null;
    return recado(
      "O typelead não está aberto neste computador.\nAbra o programa (typelead.exe) e clique em Tentar de novo.",
      true,
    );
  }
  aberto = video;
  quadro.src = `${SERVIDOR}/?v=${video}&extensao=1`;
  document.getElementById("recado").hidden = true;
  quadro.hidden = false;
  return undefined;
}

async function recomecar() {
  const { url } = await chrome.tabs.get(aba);
  await mostrar(url);
}

const SEM_PAGINA =
  "A página do YouTube não respondeu. Recarregue a aba do vídeo (F5); a extensão só entra nas páginas abertas depois de instalada.";

window.addEventListener("message", async (evento) => {
  // Só a prática, servida pelo programa, fala com a página do YouTube.
  if (evento.source !== quadro.contentWindow || evento.origin !== SERVIDOR) return;
  const pedido = evento.data;
  if (pedido?.typelead !== 1) return;
  let resposta;
  try {
    resposta = (await chrome.tabs.sendMessage(aba, pedido)) ?? { erro: { mensagem: SEM_PAGINA } };
  } catch {
    resposta = { erro: { mensagem: SEM_PAGINA } };
  }
  quadro.contentWindow?.postMessage({ ...resposta, typelead: 1, numero: pedido.numero }, SERVIDOR);
});

// O YouTube muda de vídeo sem recarregar a página; a prática acompanha.
chrome.tabs.onUpdated.addListener((id, mudanca) => {
  if (id === aba && mudanca.url) mostrar(mudanca.url);
});

document.getElementById("tentar").addEventListener("click", recomecar);
recomecar();
