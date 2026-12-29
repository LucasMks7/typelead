"""As palavras e expressões que a pessoa encontra em qualquer lugar e quer aprender."""

from dataclasses import dataclass

TERMO_MAXIMO = 200
SIGNIFICADO_MAXIMO = 500
FRASE_MAXIMA = 2000

# O que vem grudado quando a palavra é copiada de um texto.
PONTAS = " .,;:!?…\"“”()[]"


@dataclass(frozen=True)
class Anotacao:
    termo: str
    significado: str = ""
    frase: str = ""
    # A fala de onde veio, quando foi guardada durante a prática.
    fala_id: int | None = None


class JaNoCaderno(ValueError):
    """Outra linha do caderno já tem esta palavra."""


def limpar(termo: str) -> str:
    """O termo como aparece no caderno: em uma linha e sem a pontuação das pontas."""
    return " ".join(termo.split()).strip(PONTAS)


def chave(termo: str) -> str:
    """Diz se duas são a mesma: "Give up!" e "give up", sim; "give up" e "giveup", não."""
    return limpar(termo).replace("’", "'").casefold()


def juntar(antes: str, novo: str, separador: str, maximo: int) -> str:
    """Soma o que é novo ao que já estava anotado, sem repetir. Se não couber, fica o de antes."""
    novo = novo.strip()
    if not antes or not novo:
        return antes or novo
    if novo.casefold() in (parte.strip().casefold() for parte in antes.split(separador.strip(" "))):
        return antes
    junto = f"{antes}{separador}{novo}"
    return junto if len(junto) <= maximo else antes
