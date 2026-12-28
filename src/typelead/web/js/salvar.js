// A fila desta página. O que outra deixou guardado segue já, antes de tudo.

import { Fila } from "./fila.js";

function aparelho() {
  try {
    return localStorage;
  } catch {
    // Bloqueado pelo navegador: a fila fica só na memória.
    return undefined;
  }
}

export const fila = new Fila(aparelho());

/** Quando o que outra página deixou já foi salvo. Traz os motivos do que foi recusado. */
export const recuperada = fila.recuperar();
