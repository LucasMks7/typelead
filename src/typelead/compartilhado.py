"""O que chega pelo menu Compartilhar do Android: o link de um vídeo ou algo para o caderno."""

import re
from urllib.parse import urlencode

from .links import LinkInvalido, reconhecer

ENDERECO = re.compile(r"https?://\S+", re.IGNORECASE)


def destino(titulo: str, texto: str, link: str) -> str:
    """A página que recebe o que foi compartilhado: a prática do vídeo ou o caderno.

    Só escolhe e preenche. Nada é salvo antes de a pessoa confirmar na página.
    """
    # O Android não tem um campo para o link: ele vem no meio do texto, às vezes no título.
    for endereco in ENDERECO.findall(" ".join((link, texto, titulo))):
        try:
            video = reconhecer(endereco)
        except LinkInvalido:
            continue
        return "/?" + urlencode({"v": video.id} | ({"t": video.inicio} if video.inicio else {}))
    # O Chrome junta o endereço da página ao trecho selecionado nela. O título só serve
    # sem texto: com um link, ele é o nome da página, e não algo que a pessoa escolheu.
    escrito = ENDERECO.sub("", texto or titulo).strip()
    return "/caderno.html?" + urlencode({"texto": escrito})
