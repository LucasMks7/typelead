"""O nome pelo qual o celular chega a este computador, na rede privada do Tailscale.

Fica em um arquivo ao lado do banco, e não no código: o endereço é da pessoa.
"""

import re
from pathlib import Path

ARQUIVO = "celular.txt"

# Só os nomes do Tailscale. O typelead não tem login: atender por um endereço público
# deixaria qualquer um entrar.
NOME = re.compile(r"[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.ts\.net")


class NomeInvalido(ValueError):
    """O texto não é o nome de um computador no Tailscale."""


def reconhecer(texto: str) -> str:
    """Aceita o nome ou o endereço inteiro, como o Tailscale o mostra."""
    nome = texto.strip().lower().removeprefix("https://").rstrip("/").removesuffix(".")
    if not NOME.fullmatch(nome):
        raise NomeInvalido(
            f"{texto!r} não é um nome do Tailscale. Ele se parece com computador.tail1234.ts.net "
            "e aparece ao rodar: tailscale serve status"
        )
    return nome


def guardar(pasta: Path, nome: str) -> None:
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / ARQUIVO).write_text(nome, encoding="utf-8")


def esquecer(pasta: Path) -> None:
    (pasta / ARQUIVO).unlink(missing_ok=True)


def guardado(pasta: Path) -> str | None:
    """O nome salvo. Um arquivo estragado vale como nenhum: o programa abre só para este computador."""
    try:
        return reconhecer((pasta / ARQUIVO).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
