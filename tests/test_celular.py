"""O nome deste computador no Tailscale."""

import pytest

from typelead import celular

CERTO = "computador.tail1234.ts.net"


@pytest.mark.parametrize(
    "texto",
    [CERTO, f"https://{CERTO}", f"https://{CERTO}/", f"  {CERTO.upper()}\n", f"{CERTO}.", "pc-da-sala.cauda-longa.ts.net"],
)
def test_aceita_o_nome_como_o_tailscale_o_mostra(texto):
    assert celular.reconhecer(texto).endswith(".ts.net")


@pytest.mark.parametrize(
    "texto",
    [
        "",
        "ts.net",
        "computador.ts.net",
        "meusite.com",
        "localhost",
        f"{CERTO}.exemplo.com",
        f"http://{CERTO}",
        f"{CERTO}:8765",
        f"{CERTO}/pagina",
        f"alguem@{CERTO}",
        f"{CERTO}\nexemplo.com",
        "computador.tail1234xts.net",
    ],
)
def test_recusa_o_resto(texto):
    with pytest.raises(celular.NomeInvalido):
        celular.reconhecer(texto)


def test_guarda_le_e_esquece(tmp_path):
    pasta = tmp_path / "typelead"
    assert celular.guardado(pasta) is None
    celular.guardar(pasta, CERTO)
    assert celular.guardado(pasta) == CERTO
    celular.esquecer(pasta)
    celular.esquecer(pasta)
    assert celular.guardado(pasta) is None


@pytest.mark.parametrize("estragado", [b"", b"exemplo.com", b"\xff\xfe\x00"])
def test_arquivo_estragado_deixa_o_celular_de_fora(tmp_path, estragado):
    (tmp_path / celular.ARQUIVO).write_bytes(estragado)
    assert celular.guardado(tmp_path) is None
