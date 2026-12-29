// A página do caderno: guardar, editar e arquivar.

import { insistir, pedir } from "./api.js";
import { contar, impedimento, lerCompartilhado, lerPalavras, partir } from "./anotacoes.js";
import { criar } from "./desenho.js";
import "./fechado.js";
import { fila, recuperada } from "./salvar.js";
import { comDedo } from "./toque.js";

const $ = (id) => document.getElementById(id);

const FILTROS = {
  estudar: ({ arquivada }) => !arquivada,
  arquivadas: ({ arquivada }) => arquivada,
};

let anotacoes = [];
let editando; // o número da que está aberta para edição

const vezes = (quantas, uma, varias) => `${quantas} ${quantas === 1 ? uma : varias}`;

function dizer(texto, erro = false) {
  $("estado").textContent = texto;
  $("estado").classList.toggle("errado", erro);
}

// Guardar

function aoEscrever() {
  const palavras = lerPalavras($("palavras").value);
  // Um significado e uma frase servem a uma palavra, não a uma lista. Sem nenhuma, os
  // campos só afastariam as que já estão no caderno, a não ser que tenham algo escrito.
  const vazios = !$("significado").value && !$("frase").value;
  $("de-uma").hidden = palavras.length > 1 || (palavras.length === 0 && vazios);
  $("guardar").textContent = palavras.length > 1 ? `Guardar ${palavras.length} palavras` : "Guardar";
}

/** O que o menu Compartilhar do Android trouxe (compartilhado.py). */
function receberCompartilhado() {
  const texto = new URLSearchParams(location.search).get("texto");
  if (texto === null) return;
  // Recarregar a página não deve preencher de novo o que já foi guardado.
  history.replaceState(null, "", location.pathname);
  const { palavras, frase } = lerCompartilhado(texto);
  $("palavras").value = palavras;
  $("frase").value = frase;
  if (frase) dizer("Qual palavra ou expressão desta frase você quer aprender?");
  else if (!palavras) dizer("Não veio nenhum texto. Selecione a palavra, e não só o link, e compartilhe de novo.", true);
}

async function guardar(evento) {
  evento.preventDefault();
  const palavras = lerPalavras($("palavras").value);
  if (palavras.length === 1) {
    palavras[0].significado = [palavras[0].significado, $("significado").value.trim()].filter(Boolean).join("; ");
    palavras[0].frase = $("frase").value.trim();
  }
  const motivo = impedimento(palavras);
  if (motivo) {
    dizer(motivo, true);
    $("palavras").focus();
    return;
  }
  const escrito = ["palavras", "significado", "frase"].map((id) => [id, $(id).value]);
  $("anotar").reset();
  aoEscrever();
  dizer("Guardando…");
  // No celular, o teclado fechado deixa ver a palavra entrar na lista.
  if (comDedo()) document.activeElement?.blur();
  else $("palavras").focus();
  try {
    const feito = await fila.enviar("/api/caderno", { palavras });
    await carregar();
    dizer(contar(feito));
  } catch (erro) {
    // Devolve o que foi escrito, a não ser que a pessoa já esteja em outra.
    if (escrito.every(([id]) => !$(id).value)) for (const [id, valor] of escrito) $(id).value = valor;
    aoEscrever();
    dizer(erro.message, true);
  }
}

// A lista

function botao(texto, aoClicar, classe = "discreto") {
  const novo = criar("button", texto, { type: "button", className: classe });
  novo.addEventListener("click", aoClicar);
  return novo;
}

function desenhar(anotacao) {
  const { id, termo, significado, frase, arquivada } = anotacao;
  const item = criar("li", "", { className: "verbete" });
  if (id === editando) {
    item.append(formulario(anotacao));
    return item;
  }
  item.append(criar("strong", termo, { className: "termo", lang: "en" }));
  if (significado) item.append(criar("p", significado));
  for (const linha of frase.split("\n").filter(Boolean)) {
    const [antes, palavra, depois] = partir(linha, termo);
    const exemplo = criar("p", "", { className: "exemplo pe", lang: "en" });
    exemplo.append(antes, criar("b", palavra), depois);
    item.append(exemplo);
  }
  const acoes = criar("div", "", { className: "acoes" });
  acoes.append(
    botao("Editar", () => abrirEdicao(id)),
    botao(arquivada ? "Voltar a estudar" : "Arquivar", () => arquivar(anotacao, !arquivada)),
  );
  // Há um botão destes por palavra: o leitor de tela precisa saber de qual é.
  for (const cada of acoes.children) cada.setAttribute("aria-label", `${cada.textContent}: ${termo}`);
  item.append(acoes);
  return item;
}

function campo(rotulo, tag, valor, mais) {
  const caixa = criar("label", rotulo);
  const entrada = criar(tag, "", { value: valor, ...mais });
  if (mais.lang) for (const [nome, sem] of [["autocapitalize", "off"], ["autocorrect", "off"]]) entrada.setAttribute(nome, sem);
  caixa.append(entrada);
  return [caixa, entrada];
}

function formulario({ id, termo, significado, frase }) {
  const form = criar("form", "", { className: "anotar" });
  const [caixaTermo, entradaTermo] = campo("Palavra ou expressão", "input", termo, { lang: "en", maxLength: 200, spellcheck: false, required: true });
  const [caixaSignificado, entradaSignificado] = campo("Significado", "input", significado, { maxLength: 500 });
  const [caixaFrase, entradaFrase] = campo("Frases, uma por linha", "textarea", frase, { lang: "en", maxLength: 2000, spellcheck: false, rows: 2 });
  const erro = criar("p", "", { className: "errado" });
  erro.setAttribute("role", "alert");
  const acoes = criar("div", "", { className: "acoes" });
  acoes.append(criar("button", "Salvar", { className: "principal" }), botao("Cancelar", fecharEdicao, ""));
  form.append(caixaTermo, caixaSignificado, caixaFrase, erro, acoes);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const dados = { termo: entradaTermo.value, significado: entradaSignificado.value, frase: entradaFrase.value };
    if (lerPalavras(dados.termo).length === 0) return (erro.textContent = "Escreva a palavra em inglês.");
    try {
      await fila.enviar(`/api/caderno/${id}`, dados, "PUT");
      editando = undefined;
      await carregar();
      dizer(`“${dados.termo.trim()}” foi salva.`);
    } catch (recusa) {
      // Continua aberta: o que foi escrito não se perde.
      erro.textContent = recusa.message;
    }
  });
  form.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") fecharEdicao();
  });
  return form;
}

function abrirEdicao(id) {
  editando = id;
  mostrar();
  $("lista").querySelector("form input").focus();
}

function fecharEdicao() {
  editando = undefined;
  mostrar();
}

async function arquivar({ id, termo }, arquivada) {
  try {
    await fila.enviar(`/api/caderno/${id}/arquivada`, { arquivada }, "PUT");
    await carregar();
    dizer(arquivada ? `“${termo}” foi para o arquivo.` : `“${termo}” voltou para o estudo.`);
  } catch (erro) {
    dizer(erro.message, true);
  }
}

function mostrar() {
  const filtro = document.querySelector('input[name="filtro"]:checked').value;
  const mostradas = anotacoes.filter(FILTROS[filtro]);
  $("lista").replaceChildren(...mostradas.map(desenhar));
  $("vazio").hidden = mostradas.length > 0;
  $("vazio").textContent = filtro === "estudar" ? "Tudo arquivado por enquanto." : "Nada arquivado.";
}

async function carregar() {
  await recuperada;
  anotacoes = await insistir(() => pedir("/api/caderno"));
  const estudar = anotacoes.filter(FILTROS.estudar).length;
  $("com-palavras").hidden = anotacoes.length === 0;
  $("resumo").textContent =
    anotacoes.length === 0
      ? "O que você encontrar em inglês, em qualquer lugar, e quiser aprender."
      : `${vezes(estudar, "palavra", "palavras")} para aprender${estudar < anotacoes.length ? ` e ${vezes(anotacoes.length - estudar, "arquivada", "arquivadas")}` : ""}.`;
  mostrar();
}

$("anotar").addEventListener("submit", guardar);
$("palavras").addEventListener("input", aoEscrever);
$("palavras").addEventListener("keydown", (evento) => {
  if (evento.key !== "Enter" || !(evento.ctrlKey || evento.metaKey)) return;
  evento.preventDefault();
  $("anotar").requestSubmit();
});
for (const opcao of document.querySelectorAll('input[name="filtro"]')) opcao.addEventListener("change", mostrar);
receberCompartilhado();
aoEscrever();
if (!comDedo()) $("palavras").focus();
carregar().catch((erro) => dizer(erro.message, true));
