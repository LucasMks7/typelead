from urllib.parse import parse_qs, urlsplit

import pytest

from typelead.compartilhado import destino

VIDEO = "dQw4w9WgXcQ"


def aberto(titulo="", texto="", link=""):
    """A página e o que ela recebe."""
    partes = urlsplit(destino(titulo, texto, link))
    return partes.path, {nome: valor for nome, (valor,) in parse_qs(partes.query, keep_blank_values=True).items()}


@pytest.mark.parametrize(
    "recebido",
    [
        # O aplicativo do YouTube manda o link no texto.
        {"titulo": 'Assista a "Título" no YouTube', "texto": f"https://youtu.be/{VIDEO}?si=abc"},
        {"texto": f"Olha isto: https://www.youtube.com/shorts/{VIDEO}\nMuito bom"},
        {"link": f"https://m.youtube.com/watch?v={VIDEO}"},
        {"titulo": f"https://youtu.be/{VIDEO}"},
        {"texto": f"https://exemplo.com/a HTTPS://youtu.be/{VIDEO}"},
    ],
)
def test_link_do_youtube_abre_a_pratica(recebido):
    assert aberto(**recebido) == ("/", {"v": VIDEO})


def test_o_ponto_do_video_vai_junto():
    assert aberto(texto=f"https://youtu.be/{VIDEO}?t=90") == ("/", {"v": VIDEO, "t": "90"})


@pytest.mark.parametrize(
    ("recebido", "texto"),
    [
        ({"texto": "give up on"}, "give up on"),
        # O Chrome junta o endereço da página ao que foi selecionado nela.
        ({"titulo": "Um artigo", "texto": '"kettle"\n https://exemplo.com/a#:~:text=kettle'}, '"kettle"'),
        ({"titulo": "kettle"}, "kettle"),
        ({"texto": "salt & pepper + 50%"}, "salt & pepper + 50%"),
        # Só um link que não é de vídeo: o nome da página não é uma palavra para aprender.
        ({"titulo": "Um artigo", "texto": "https://exemplo.com/a"}, ""),
        ({"texto": "https://www.youtube.com/@canal"}, ""),
        ({}, ""),
    ],
)
def test_o_resto_vai_para_o_caderno(recebido, texto):
    assert aberto(**recebido) == ("/caderno.html", {"texto": texto})
