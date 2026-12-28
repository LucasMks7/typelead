// O aviso de que o programa foi fechado. Some sozinho quando ele volta.

import { conexao, pedir } from "./api.js";
import { criar } from "./desenho.js";
import { recuperada } from "./salvar.js";

const aviso = criar("div", "", { className: "aviso erro fechado", hidden: true });
aviso.setAttribute("role", "alert");
// No celular, não há o que abrir aqui: o programa está no computador.
const noComputador = location.hostname === "localhost";
const explicacao = criar("p");
if (noComputador) {
  explicacao.append(
    criar("b", "O typelead está fechado. Suas respostas ficam guardadas."),
    criar("span", " Abra-o de novo no PowerShell e deixe a janela aberta. Esta página se reconecta sozinha."),
  );
} else {
  explicacao.append(
    criar("b", "Sem contato com o computador. Suas respostas ficam guardadas aqui."),
    criar("span", " Ele precisa estar ligado, com o typelead aberto, e o Tailscale, ligado neste celular. Esta página se reconecta sozinha."),
  );
}
const comando = criar("code", "typelead");
const copiar = criar("button", "Copiar", { type: "button" });
const linha = criar("p", "", { className: "comando", hidden: !noComputador });
linha.append(comando, copiar);
aviso.append(explicacao, linha);
document.querySelector("main").prepend(aviso);

copiar.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(comando.textContent);
    copiar.textContent = "Copiado";
  } catch {
    copiar.textContent = "Copie pelo texto";
  }
  setTimeout(() => (copiar.textContent = "Copiar"), 1500);
});

conexao.addEventListener("caiu", () => (aviso.hidden = false));
conexao.addEventListener("voltou", () => (aviso.hidden = true));

// O que outra página guardou e o typelead recusou.
recuperada.then(([motivo]) => {
  if (!motivo) return;
  const recusa = criar("p", `Uma resposta guardada não foi salva. ${motivo}`, { className: "aviso erro" });
  recusa.setAttribute("role", "alert");
  aviso.after(recusa);
});

// Pedido agora, enquanto há quem responda.
pedir("/api/programa")
  .then((programa) => {
    // As aspas protegem um caminho com espaço; o & é do PowerShell.
    comando.textContent = `& "${programa.comando}"`;
  })
  .catch(() => {});
