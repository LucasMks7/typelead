// Na tela estreita do celular, o que se muda de vez em quando sai da frente: vai para
// uma folha, aberta pelo botão Opções. No computador, fica tudo à vista.

const $ = (id) => document.getElementById(id);

const ACOES = ["ajustar", "legenda-errada", "abrir-legenda"];

export function ligarOpcoes() {
  const estreita = matchMedia("(max-width: 48rem)");
  // Onde cada coisa mora no computador.
  const casas = ["ajustes", ...ACOES].map((id) => ({ item: $(id), casa: $(id).parentElement, depois: $(id).nextSibling }));

  function arrumar() {
    if (estreita.matches) {
      $("opcoes-escolhas").append($("ajustes"));
      $("opcoes-acoes").append(...ACOES.map($));
    } else {
      $("opcoes").hidePopover();
      // Do último ao primeiro: o vizinho de cada um já está no lugar.
      for (const { item, casa, depois } of casas.toReversed()) casa.insertBefore(item, depois);
    }
  }

  // Estas levam a outro lugar: a folha sai antes, senão a próxima nasceria dentro dela.
  for (const id of ACOES) $(id).addEventListener("click", () => estreita.matches && $("opcoes").hidePopover());
  // Com o teclado aberto, sobraria pouco para as opções.
  $("opcoes").addEventListener("beforetoggle", ({ newState }) => newState === "open" && $("digitado").blur());

  estreita.addEventListener("change", arrumar);
  arrumar();
}
