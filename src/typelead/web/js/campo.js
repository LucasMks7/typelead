// O campo em que se digita a fala. Nas lacunas, ele fica invisível e o cursor é
// desenhado nas palavras.
//
// O teclado do celular compõe a palavra: até ela terminar, mexer no campo a
// desmancharia. Por isso, durante a composição, só o desenho acompanha; o campo é
// arrumado no fim.

import { Lacunas } from "./lacunas.js";
import { comDedo } from "./toque.js";

const QUEBRAS = new Set(["insertLineBreak", "insertParagraph"]);

/**
 * `resposta`: devolve a resposta atual, se houver. `aoMudar({ digitando, nova })`:
 * redesenhar; `nova` é a letra recém-digitada, se foi só uma. `aoEnter`: o Enter do
 * teclado do celular, quando ele não chega como tecla. `escolhendo(alvo)`: tocar ali
 * escolhe a palavra, em vez de levar o cursor até ela.
 */
export function ligarCampo({ campo, fala, resposta, aoMudar, aoEnter = () => {}, escolhendo = () => false }) {
  let antes = ""; // o texto antes da digitação em curso
  let compondo = false;
  let cursor = 0; // durante a composição, onde ele estaria no texto já arrumado

  const posicao = () => (compondo ? cursor : campo.selectionStart);

  function escrever() {
    const atual = resposta();
    if (!atual) return;
    const tamanho = atual.texto.length;
    // O cursor fica onde estava no texto já arrumado.
    const recebido = atual.receber(antes, campo.value, campo.selectionStart);
    atual.escrever(recebido.texto);
    let nova;
    if (atual instanceof Lacunas && atual.texto.length === tamanho + 1) {
      const { palavra, letra } = atual.cursor(recebido.posicao);
      nova = { palavra, letra: letra - 1 };
    }
    if (compondo) cursor = recebido.posicao;
    else {
      antes = atual.texto;
      if (campo.value !== atual.texto) {
        campo.value = atual.texto;
        campo.setSelectionRange(recebido.posicao, recebido.posicao);
      }
    }
    aoMudar({ digitando: true, nova });
  }

  function irPara(palavra) {
    const atual = resposta();
    const destino = atual.irPara(palavra);
    atual.escrever(destino.texto);
    compondo = false;
    antes = destino.texto;
    campo.value = destino.texto;
    campo.setSelectionRange(destino.posicao, destino.posicao);
    aoMudar({ digitando: false });
  }

  campo.addEventListener("compositionstart", () => {
    antes = resposta()?.texto ?? "";
    cursor = campo.selectionStart;
    compondo = true;
  });
  campo.addEventListener("compositionend", () => {
    // Já encerrada por aqui, quando o campo foi trocado no meio da palavra.
    if (!compondo) return;
    compondo = false;
    escrever();
  });
  campo.addEventListener("input", escrever);

  campo.addEventListener("beforeinput", (evento) => {
    const atual = resposta();
    if (!atual) return;
    if (!compondo) antes = atual.texto;
    // A fala é uma linha só. No computador, a tecla Enter já foi atendida antes daqui.
    if (QUEBRAS.has(evento.inputType)) {
      evento.preventDefault();
      aoEnter();
      return;
    }
    // O que o teclado do celular não deixa impedir, `receber` acerta depois.
    if (!evento.cancelable || !(atual instanceof Lacunas) || campo.selectionStart !== campo.selectionEnd) return;
    const palavra = atual.passo(evento.inputType, evento.data, posicao());
    if (palavra === undefined) return;
    evento.preventDefault();
    if (palavra !== null) irPara(palavra);
  });

  // O cursor das lacunas é desenhado: acompanha o do campo.
  document.addEventListener("selectionchange", () => {
    if (document.activeElement === campo && resposta() instanceof Lacunas) aoMudar({ digitando: false });
  });

  fala.addEventListener("click", ({ target }) => {
    if (!(resposta() instanceof Lacunas) || escolhendo(target)) return;
    const palavra = target.closest("[data-oculta]");
    // Quem fechou o teclado pelo "voltar" do Android deixou o foco aqui, e focar de
    // novo não o reabriria.
    if (comDedo()) campo.blur();
    campo.focus();
    if (palavra) irPara(Number(palavra.dataset.oculta));
  });

  return { irPara, posicao };
}
