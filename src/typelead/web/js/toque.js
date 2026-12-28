// O dedo e o teclado do celular: tocar em um botão não abre nem fecha o teclado.

// Antes do primeiro toque, vale o que o aparelho tem de principal.
let dedo = matchMedia("(pointer: coarse)").matches;
document.addEventListener("pointerdown", ({ pointerType }) => (dedo = pointerType === "touch"), true);

/** A pessoa está usando o dedo, e não o mouse. */
export const comDedo = () => dedo;

/**
 * Tocados com o dedo, estes elementos não tiram o foco de onde está: se o teclado
 * está aberto, continua; se está fechado, também. O clique acontece igual.
 */
export function manterTeclado(seletor) {
  document.addEventListener("mousedown", (evento) => {
    if (dedo && evento.target.closest(seletor)) evento.preventDefault();
  });
}

/** Devolve o foco ao ditado. Com o dedo, não: abriria o teclado sem a pessoa pedir. */
export function voltarAoDitado(campo) {
  if (!dedo) campo.focus();
}
