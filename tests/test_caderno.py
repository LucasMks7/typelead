from datetime import datetime, timedelta, timezone

import pytest

from typelead.banco import Banco
from typelead.caderno import JaNoCaderno, chave, juntar, limpar


@pytest.fixture
def banco():
    banco = Banco()
    yield banco
    banco.fechar()


def guardar(banco, *termos, significado="", frase="", **envio):
    """Só o que aconteceu, sem as listas vazias."""
    feito = banco.guardar_no_caderno([(termo, significado, frase) for termo in termos], **envio)
    return {como: quais for como, quais in feito.items() if quais}


def termos(banco, arquivadas=False):
    return [linha["termo"] for linha in banco.caderno() if linha["arquivada"] == arquivadas]


@pytest.mark.parametrize(
    ("escrito", "limpo"),
    [("  give   up\n on ", "give up on"), ("“Kettle!”", "Kettle"), ("(well-known)", "well-known"), ("'cause", "'cause"), ("?!", "")],
)
def test_limpa_o_que_vem_grudado(escrito, limpo):
    assert limpar(escrito) == limpo


def test_quando_duas_sao_a_mesma():
    assert chave("Give up!") == chave("give  up")
    assert chave("don’t") == chave("don't")
    assert chave("give up") != chave("giveup")


def test_juntar_soma_sem_repetir():
    assert juntar("", "chaleira", "; ", 50) == "chaleira"
    assert juntar("chaleira", "", "; ", 50) == "chaleira"
    assert juntar("chaleira", "bule", "; ", 50) == "chaleira; bule"
    assert juntar("chaleira; bule", " Bule ", "; ", 50) == "chaleira; bule"
    assert juntar("One.\nTwo.", "Two.", "\n", 50) == "One.\nTwo."
    assert juntar("chaleira", "bule", "; ", 10) == "chaleira"


def test_a_mais_nova_vem_primeiro_e_as_do_mesmo_envio_na_ordem_escrita(banco):
    guardar(banco, "old", quando=datetime.now(timezone.utc) - timedelta(days=1))
    assert guardar(banco, "one", "two") == {"novas": ["one", "two"]}
    assert termos(banco) == ["one", "two", "old"]


def test_guardar_de_novo_soma_e_nao_repete(banco):
    guardar(banco, "Kettle", significado="chaleira", frase="The kettle is on.")
    feito = guardar(banco, "kettle.", significado="bule", frase="Put the kettle on.")
    assert feito == {"somadas": ["Kettle"]}
    assert guardar(banco, "kettle", significado="Bule") == {"repetidas": ["Kettle"]}
    (linha,) = banco.caderno()
    assert (linha["termo"], linha["significado"]) == ("Kettle", "chaleira; bule")
    assert linha["frase"] == "The kettle is on.\nPut the kettle on."


def test_a_mesma_duas_vezes_no_mesmo_envio(banco):
    assert guardar(banco, "kettle", "Kettle", pedido="p1") == {"novas": ["kettle"], "repetidas": ["kettle"]}
    assert termos(banco) == ["kettle"]


def test_guardar_uma_arquivada_a_traz_de_volta(banco):
    guardar(banco, "kettle", significado="chaleira")
    numero = banco.caderno()[0]["id"]
    assert banco.arquivar_no_caderno(numero, True)
    assert (termos(banco), termos(banco, arquivadas=True)) == ([], ["kettle"])
    assert guardar(banco, "kettle") == {"voltaram": ["kettle"]}
    assert banco.caderno()[0]["significado"] == "chaleira"
    assert termos(banco) == ["kettle"]


def test_o_pedido_repetido_conta_a_mesma_historia(banco):
    """A confirmação se perdeu no caminho: para a pessoa, a palavra acabou de entrar."""
    assert guardar(banco, "kettle", "Kettle", significado="chaleira", pedido="p1")["novas"] == ["kettle"]
    assert guardar(banco, "kettle", "Kettle", significado="chaleira", pedido="p1") == {"novas": ["kettle"]}
    assert guardar(banco, "kettle", pedido="p2") == {"repetidas": ["kettle"]}
    assert len(banco.caderno()) == 1


def test_editar(banco):
    guardar(banco, "ketle", "teapot")
    numero = banco.caderno()[0]["id"]
    assert banco.editar_no_caderno(numero, " kettle ", "chaleira", "")
    assert termos(banco) == ["kettle", "teapot"]
    # Mudar só as maiúsculas da própria palavra não é repetir.
    assert banco.editar_no_caderno(numero, "Kettle", "chaleira", "")
    with pytest.raises(JaNoCaderno):
        banco.editar_no_caderno(numero, "Teapot", "", "")
    assert banco.caderno()[0]["termo"] == "Kettle"
    assert not banco.editar_no_caderno(99, "cup", "", "")
    assert not banco.arquivar_no_caderno(99, True)
