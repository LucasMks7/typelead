// Roda na página do YouTube. Content scripts não podem ser módulos; o trabalho fica
// em tocador.js, carregado como módulo na primeira vez.

let tocador;

chrome.runtime.onMessage.addListener((pedido, _remetente, responder) => {
  if (pedido?.typelead !== 1) return false;
  tocador ??= import(chrome.runtime.getURL("tocador.js"));
  tocador
    .then((modulo) => modulo.atender(pedido))
    .then(
      (resposta) => responder({ resposta }),
      (erro) => responder({ erro: { mensagem: erro.message, nome: erro.name } }),
    );
  // A resposta chega depois: a fala pode durar segundos.
  return true;
});
