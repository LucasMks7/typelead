import time

import pytest
from fastapi.testclient import TestClient

from typelead.banco import Banco
from typelead.legendas import Fala
from typelead.servidor import criar_app
from typelead.traducao import Tradutor
from typelead.transcricao import FalhaNaTranscricao
from typelead.transcricoes import Transcricoes
from typelead.youtube import Achado, FalhaNoYouTube

BASE = "http://localhost:8765"
MARCAS = {"marcas": [{"gravado": 0, "video": 0}, {"gravado": 1, "video": 1}]}


@pytest.fixture
def pasta(tmp_path):
    return tmp_path


def montar(pasta, transcrever=lambda *_: [Fala(1, 2, "The kettle.")], **outros):
    opcoes = {"carregar": lambda: (object(), "cpu"), "ler": lambda som: som.read_bytes(), **outros}
    return TestClient(criar_app(Transcricoes(transcrever=transcrever, pasta=pasta, **opcoes)), base_url=BASE)


@pytest.fixture
def cliente(pasta):
    return montar(pasta)


# A página e as proteções


def test_entrega_a_pagina_inicial(cliente):
    resposta = cliente.get("/")
    assert resposta.status_code == 200
    assert "typelead" in resposta.text
    assert cliente.get("/validacao.html").status_code == 200


def test_javascript_sai_com_o_tipo_que_o_navegador_exige_de_um_modulo(cliente):
    assert cliente.get("/js/medidas.js").headers["content-type"].startswith("text/javascript")


def test_manda_o_referer_que_o_player_do_youtube_exige(cliente):
    assert cliente.get("/").headers["referrer-policy"] == "strict-origin-when-cross-origin"


@pytest.mark.parametrize("host", ["localhost", "localhost:8765"])
def test_aceita_o_nome_deste_computador(cliente, host):
    assert cliente.get("/", headers={"host": host}).status_code == 200


@pytest.mark.parametrize("host", ["127.0.0.1", "127.0.0.1:8765", "127.0.0.1:80@exemplo.com"])
def test_a_pagina_aberta_pelo_numero_vai_para_o_nome(cliente, host):
    resposta = cliente.get("/validacao.html?v=abc&t=3", headers={"host": host}, follow_redirects=False)
    assert resposta.status_code == 307
    assert resposta.headers["location"] == "http://localhost:8765/validacao.html?v=abc&t=3"
    assert resposta.headers["referrer-policy"] == "strict-origin-when-cross-origin"


def test_o_desvio_nao_leva_a_outro_site(cliente):
    resposta = cliente.get("//exemplo.com/a", headers={"host": "127.0.0.1:8765"}, follow_redirects=False)
    assert resposta.headers["location"].startswith("http://localhost:8765/")


def test_a_api_pelo_numero_nao_e_desviada(cliente):
    resposta = cliente.get("/api/transcricoes/x", headers={"host": "127.0.0.1:8765"}, follow_redirects=False)
    assert resposta.status_code == 404


def test_outro_site_pelo_numero_continua_recusado(cliente):
    cabecalhos = {"host": "127.0.0.1:8765", "origin": "https://exemplo.com"}
    assert cliente.get("/", headers=cabecalhos, follow_redirects=False).status_code == 403


@pytest.mark.parametrize("host", ["exemplo.com", "exemplo.com:8765", "127.0.0.1.exemplo.com", ""])
def test_recusa_outro_nome_apontado_para_este_computador(cliente, host):
    assert cliente.get("/", headers={"host": host}).status_code == 403


@pytest.mark.parametrize("origem", ["https://exemplo.com", "http://127.0.0.1:9999", "https://127.0.0.1:8765", "null"])
def test_recusa_pedido_vindo_de_outro_site(cliente, origem):
    assert cliente.post("/api/transcricoes", json=MARCAS, headers={"origin": origem}).status_code == 403


def test_aceita_pedido_da_propria_pagina(cliente):
    assert cliente.post("/api/transcricoes", json=MARCAS, headers={"origin": BASE}).status_code == 201


def test_recusa_formulario_de_outro_site_mesmo_sem_origem(cliente):
    resposta = cliente.post("/api/transcricoes", json=MARCAS, headers={"sec-fetch-site": "cross-site"})
    assert resposta.status_code == 403


# Instalar no celular


@pytest.mark.parametrize("pagina", ["/", "/palavras.html", "/caderno.html", "/revisao.html"])
def test_as_paginas_podem_ser_instaladas_e_encolhem_com_o_teclado(cliente, pagina):
    texto = cliente.get(pagina).text
    assert '<link rel="manifest" href="manifest.json" />' in texto
    assert "interactive-widget=resizes-content" in texto


def test_o_manifesto_aponta_para_icones_que_existem_no_tamanho_dito(cliente):
    resposta = cliente.get("/manifest.json")
    assert resposta.headers["content-type"].startswith("application/json")
    manifesto = resposta.json()
    assert manifesto["display"] == "standalone"
    assert {"192x192", "512x512"} <= {icone["sizes"] for icone in manifesto["icons"]}
    for icone in manifesto["icons"]:
        imagem = cliente.get(f"/{icone['src']}")
        assert imagem.headers["content-type"] == "image/png"
        # A largura e a altura ficam no começo do PNG.
        largura, altura = (int.from_bytes(imagem.content[i : i + 4], "big") for i in (16, 20))
        assert f"{largura}x{altura}" == icone["sizes"]


def test_o_menu_compartilhar_leva_a_uma_pagina_que_existe(cliente):
    alvo = cliente.get("/manifest.json").json()["share_target"]
    assert alvo["method"] == "GET"
    enviar = {alvo["params"]["title"]: "Um vídeo", alvo["params"]["text"]: "https://youtu.be/dQw4w9WgXcQ?t=42"}
    resposta = cliente.get(alvo["action"], params=enviar, follow_redirects=False)
    assert (resposta.status_code, resposta.headers["location"]) == (303, "/?v=dQw4w9WgXcQ&t=42")
    resposta = cliente.get(alvo["action"], params={alvo["params"]["text"]: "give up on"})
    assert (resposta.status_code, resposta.url.path) == (200, "/caderno.html")
    # Abrir o endereço não guarda nada: outro site também pode levar a pessoa até ele.
    assert cliente.get("/api/caderno").json() == []


# O celular, pelo Tailscale

NO_CELULAR = "computador.tail1234.ts.net"


@pytest.fixture
def pelo_celular(pasta):
    app = criar_app(Transcricoes(pasta=pasta), nome_no_celular=NO_CELULAR)
    return TestClient(app, base_url=BASE, headers={"host": NO_CELULAR})


def test_o_celular_abre_a_pagina_e_salva(pelo_celular):
    assert pelo_celular.get("/", follow_redirects=False).status_code == 200
    resposta = pelo_celular.put(
        "/api/palavras", json={"forma": "kettle", "sabida": True}, headers={"origin": f"https://{NO_CELULAR}"}
    )
    assert resposta.status_code == 204


def test_com_o_celular_ligado_o_computador_continua_entrando(pelo_celular):
    cabecalhos = {"host": "localhost:8765", "origin": BASE}
    assert pelo_celular.get("/api/resumo", headers=cabecalhos).status_code == 200


def test_sem_o_nome_configurado_o_celular_nao_entra(cliente):
    assert cliente.get("/", headers={"host": NO_CELULAR}).status_code == 403


@pytest.mark.parametrize(
    "host", ["outro.tail1234.ts.net", f"{NO_CELULAR}.exemplo.com", f"x.{NO_CELULAR}", f"{NO_CELULAR}:9999"]
)
def test_so_o_nome_configurado_entra(pelo_celular, host):
    assert pelo_celular.get("/", headers={"host": host}).status_code == 403


@pytest.mark.parametrize(
    "origem", [f"http://{NO_CELULAR}", "https://exemplo.com", BASE, f"https://{NO_CELULAR}.exemplo.com", "null"]
)
def test_outro_site_aberto_no_celular_nao_mexe_aqui(pelo_celular, origem):
    resposta = pelo_celular.put(
        "/api/palavras", json={"forma": "kettle", "sabida": True}, headers={"origin": origem}
    )
    assert resposta.status_code == 403


def test_a_origem_do_celular_nao_vale_no_nome_do_computador(pelo_celular):
    cabecalhos = {"host": "localhost:8765", "origin": f"https://{NO_CELULAR}"}
    assert pelo_celular.get("/api/resumo", headers=cabecalhos).status_code == 403


@pytest.mark.parametrize("host", [NO_CELULAR, "localhost:8765"])
def test_recusa_o_que_vem_da_internet_pelo_funnel(pelo_celular, host):
    cabecalhos = {"host": host, "Tailscale-Funnel-Request": "?1"}
    assert pelo_celular.get("/", headers=cabecalhos).status_code == 403


@pytest.mark.parametrize("caminho", ["/js/", "/nao-existe", "/%2e%2e/servidor.py", "/docs", "/openapi.json"])
def test_nao_lista_pastas_nem_sai_da_pasta_web(cliente, caminho):
    assert cliente.get(caminho).status_code == 404


# A transcrição


def criar(cliente):
    return cliente.post("/api/transcricoes", json=MARCAS).json()["id"]


def esperar(cliente, identificador):
    for _ in range(200):
        trabalho = cliente.get(f"/api/transcricoes/{identificador}").json()
        if trabalho["estado"] in {"pronto", "falhou"}:
            return trabalho
        time.sleep(0.01)
    raise AssertionError("não terminou")


def test_transcreve_e_apaga_o_som(cliente, pasta):
    identificador = criar(cliente)
    assert cliente.get(f"/api/transcricoes/{identificador}").json()["estado"] == "esperando_som"
    assert cliente.put(f"/api/transcricoes/{identificador}/som", content=b"som").status_code == 202
    trabalho = esperar(cliente, identificador)
    assert trabalho["estado"] == "pronto"
    assert [fala["texto"] for fala in trabalho["falas"]] == ["The kettle."]
    assert list(pasta.iterdir()) == []


@pytest.mark.parametrize(
    ("erro", "mensagem"),
    [(FalhaNaTranscricao("A gravação está muda."), "muda"), (ValueError("interno"), "inesperado")],
)
def test_falha_chega_explicada_e_o_som_e_apagado(pasta, erro, mensagem):
    def falhar(*_):
        raise erro

    cliente = montar(pasta, transcrever=falhar)
    identificador = criar(cliente)
    cliente.put(f"/api/transcricoes/{identificador}/som", content=b"som")
    trabalho = esperar(cliente, identificador)
    assert trabalho["estado"] == "falhou" and mensagem in trabalho["erro"]
    assert list(pasta.iterdir()) == []


def test_o_modelo_e_carregado_uma_vez_so(pasta):
    cargas = []
    cliente = montar(pasta, carregar=lambda: (cargas.append(1) or object(), "cpu"))
    for _ in range(2):
        identificador = criar(cliente)
        cliente.put(f"/api/transcricoes/{identificador}/som", content=b"som")
        esperar(cliente, identificador)
    assert len(cargas) == 1


def test_depois_de_uma_falha_a_fila_continua(pasta):
    respostas = [FalhaNaTranscricao("muda"), None]

    def transcrever(*_):
        erro = respostas.pop(0)
        if erro:
            raise erro
        return [Fala(1, 2, "Ok.")]

    cliente = montar(pasta, transcrever=transcrever)
    estados = []
    for _ in range(2):
        identificador = criar(cliente)
        cliente.put(f"/api/transcricoes/{identificador}/som", content=b"som")
        estados.append(esperar(cliente, identificador)["estado"])
    assert estados == ["falhou", "pronto"]


def test_gravacao_vazia_e_recusada_sem_deixar_arquivo(cliente, pasta):
    assert cliente.put(f"/api/transcricoes/{criar(cliente)}/som", content=b"").status_code == 422
    assert list(pasta.iterdir()) == []


def test_gravacao_grande_demais(pasta, monkeypatch):
    monkeypatch.setattr("typelead.servidor.TAMANHO_MAXIMO", 2)
    cliente = montar(pasta)
    assert cliente.put(f"/api/transcricoes/{criar(cliente)}/som", content=b"som").status_code == 413
    assert list(pasta.iterdir()) == []


def test_o_som_so_e_aceito_uma_vez(cliente):
    identificador = criar(cliente)
    cliente.put(f"/api/transcricoes/{identificador}/som", content=b"som")
    assert cliente.put(f"/api/transcricoes/{identificador}/som", content=b"som").status_code == 409


def test_transcricao_desconhecida(cliente):
    assert cliente.get("/api/transcricoes/nada").status_code == 404
    assert cliente.put("/api/transcricoes/nada/som", content=b"som").status_code == 404


@pytest.mark.parametrize(
    "marcas", [[], [{"gravado": 0, "video": 0}], [{"gravado": -1, "video": 0}] * 2, [{"gravado": "x", "video": 0}] * 2]
)
def test_marcas_que_nao_servem(cliente, marcas):
    assert cliente.post("/api/transcricoes", json={"marcas": marcas}).status_code == 422


def test_as_antigas_sao_esquecidas(cliente):
    primeira = criar(cliente)
    for _ in range(20):
        criar(cliente)
    assert cliente.get(f"/api/transcricoes/{primeira}").status_code == 404


# O vídeo e a legenda


def com_busca(pasta, resposta):
    def buscar(video):
        if isinstance(resposta, Exception):
            raise resposta
        return Achado(video=video, **resposta)

    return TestClient(criar_app(Transcricoes(pasta=pasta), buscar), base_url=BASE)


ACHADO = {
    "titulo": "Tea time",
    "canal": "Cozinha",
    "duracao": 60,
    "incorporavel": True,
    "origem": "autor",
    "falas": (Fala(1, 1.4, "The kettle"), Fala(1.4, 2, "is on.")),
}


def test_abre_o_video_com_as_falas_ja_divididas(pasta):
    resposta = com_busca(pasta, ACHADO).post("/api/videos", json={"link": "youtu.be/aqz-KE-bpKQ?t=9"})
    dados = resposta.json()
    assert resposta.status_code == 200
    assert (dados["id"], dados["comeco"], dados["titulo"], dados["origem"]) == ("aqz-KE-bpKQ", 9, "Tea time", "autor")
    assert [fala["texto"] for fala in dados["falas"]] == ["The kettle is on."]


def test_link_que_nao_serve_explica_o_motivo(pasta):
    resposta = com_busca(pasta, ACHADO).post("/api/videos", json={"link": "https://www.youtube.com/@blender"})
    assert resposta.status_code == 422 and "canal" in resposta.json()["detail"]


def test_video_que_nao_existe(pasta):
    resposta = com_busca(pasta, FalhaNoYouTube("indisponivel", "Não existe.")).post(
        "/api/videos", json={"link": "youtu.be/aqz-KE-bpKQ"}
    )
    assert resposta.status_code == 502 and resposta.json()["detail"] == "Não existe."


def test_recusa_do_youtube_ainda_deixa_transcrever(pasta):
    dados = (
        com_busca(pasta, FalhaNoYouTube("recusado", "Recusou."))
        .post("/api/videos", json={"link": "youtu.be/aqz-KE-bpKQ"})
        .json()
    )
    assert (dados["id"], dados["origem"], dados["falas"], dados["motivo"]) == ("aqz-KE-bpKQ", None, [], "Recusou.")


def test_abre_um_arquivo_de_legenda(cliente):
    srt = "1\n00:00:01,000 --> 00:00:02,000\nThe kettle is on.\n"
    resposta = cliente.post("/api/legendas", content=srt.encode())
    assert [fala["texto"] for fala in resposta.json()["falas"]] == ["The kettle is on."]


def test_arquivo_que_nao_e_legenda(cliente):
    assert cliente.post("/api/legendas", content=b"nada").status_code == 422
    assert cliente.post("/api/legendas", content=b"a" * 5_000_001).status_code == 413


# O que fica salvo

TENTATIVA = {
    "rodada": "0b0e7a52-0000-4000-8000-000000000000",
    "modo": "lacunas",
    "corrigir": "enter",
    "texto": "the kettle",
    "com_ajuda": False,
    "repeticoes": 1,
    "velocidade": 1,
    "duracao": 4.2,
    "itens": [{"tipo": "certa", "posicao": 0, "esperada": "The", "digitada": "the"}],
}
LINK = {"link": "youtu.be/aqz-KE-bpKQ"}


def test_video_salvo_abre_sem_consultar_o_youtube(pasta):
    vezes = []

    def buscar(video):
        vezes.append(video.id)
        return Achado(video=video, **ACHADO)

    cliente = TestClient(criar_app(Transcricoes(pasta=pasta), buscar), base_url=BASE)
    primeira = cliente.post("/api/videos", json=LINK).json()
    segunda = cliente.post("/api/videos", json=LINK).json()
    assert primeira == segunda and len(vezes) == 1
    cliente.post("/api/videos", json=LINK | {"novo": True})
    assert len(vezes) == 2


def test_marca_a_legenda_errada(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    assert fala["legenda_errada"] is False and fala["feita"] is False
    caminho = f"/api/falas/{fala['id']}/legenda-errada"
    assert cliente.put(caminho, json={"errada": True}).status_code == 204
    assert cliente.post("/api/videos", json=LINK).json()["falas"][0]["legenda_errada"] is True
    assert cliente.put("/api/falas/999/legenda-errada", json={"errada": True}).status_code == 404
    assert cliente.put(caminho, json={}).status_code == 422


def test_anula_uma_palavra_da_fala(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    assert fala["anuladas"] == []
    caminho = f"/api/falas/{fala['id']}/anuladas/1"
    assert cliente.put(caminho, json={"anulada": True, "palavra": "Ooooh"}).status_code == 204
    assert cliente.post("/api/videos", json=LINK).json()["falas"][0]["anuladas"] == [1]
    assert cliente.put(caminho, json={"anulada": False, "palavra": "Ooooh"}).status_code == 204
    assert cliente.post("/api/videos", json=LINK).json()["falas"][0]["anuladas"] == []
    assert cliente.put("/api/falas/999/anuladas/1", json={"anulada": True, "palavra": "x"}).status_code == 404
    assert cliente.put(f"/api/falas/{fala['id']}/anuladas/-1", json={"anulada": True, "palavra": "x"}).status_code == 422
    assert cliente.put(caminho, json={"anulada": True, "palavra": ""}).status_code == 422


def test_continua_de_onde_parou(pasta):
    cliente = com_busca(pasta, ACHADO)
    cliente.post("/api/videos", json=LINK)
    assert cliente.put("/api/videos/aqz-KE-bpKQ/posicao", json={"posicao": 3}).status_code == 204
    assert cliente.post("/api/videos", json=LINK).json()["posicao"] == 3
    assert cliente.put("/api/videos/aaaaaaaaaaa/posicao", json={"posicao": 3}).status_code == 404
    assert cliente.put("/api/videos/aqz-KE-bpKQ/posicao", json={"posicao": -1}).status_code == 422
    assert cliente.put("/api/videos/curto/posicao", json={"posicao": 1}).status_code == 422


def test_tentativa_certa_marca_a_fala_e_aparece_nos_recentes(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    assert cliente.post("/api/tentativas", json=TENTATIVA | {"fala_id": fala["id"]}).status_code == 201
    assert cliente.post("/api/videos", json=LINK).json()["falas"][0]["acertada"]
    recentes = cliente.get("/api/videos").json()
    assert [(v["id"], v["acertadas"], v["total"]) for v in recentes] == [("aqz-KE-bpKQ", 1, 1)]


@pytest.mark.parametrize(
    "mudanca",
    [{"modo": "outro"}, {"rodada": "x"}, {"itens": []}, {"velocidade": 0}, {"itens": [{"tipo": "x"}]}],
)
def test_tentativa_malformada(pasta, mudanca):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    assert cliente.post("/api/tentativas", json=TENTATIVA | {"fala_id": fala["id"]} | mudanca).status_code == 422


def test_tentativa_em_fala_que_nao_existe(cliente):
    assert cliente.post("/api/tentativas", json=TENTATIVA | {"fala_id": 99}).status_code == 404


def test_transcricao_salva_nao_se_perde(pasta):
    cliente = com_busca(pasta, FalhaNoYouTube("recusado", "Recusou."))
    cliente.post("/api/videos", json=LINK)
    assert cliente.get("/api/videos").json() == []
    falas = [{"inicio": 1, "fim": 2, "texto": "The kettle.", "palavras": [{"texto": "The", "inicio": 1, "fim": 1.2}]}]
    corpo = {"titulo": "Chá", "canal": "", "duracao": None, "origem": "som", "falas": falas}
    salvo = cliente.put("/api/videos/aqz-KE-bpKQ/falas", json=corpo).json()
    assert salvo["falas"][0]["id"]
    aberto = cliente.post("/api/videos", json=LINK).json()
    assert (aberto["origem"], aberto["titulo"], aberto["falas"][0]["texto"]) == ("som", "Chá", "The kettle.")


def test_video_do_computador_e_salvo_e_aberto_pelo_identificador(cliente):
    identificador = "pc-0123456789abcdef"
    assert cliente.get(f"/api/videos/{identificador}").status_code == 404
    falas = [{"inicio": 1, "fim": 2, "texto": "The kettle.", "palavras": []}]
    corpo = {"titulo": "ferias", "canal": "Vídeo do computador", "duracao": 30, "origem": "arquivo", "falas": falas}
    assert cliente.put(f"/api/videos/{identificador}/falas", json=corpo).status_code == 200
    aberto = cliente.get(f"/api/videos/{identificador}").json()
    assert (aberto["titulo"], aberto["falas"][0]["texto"]) == ("ferias", "The kettle.")
    assert cliente.put(f"/api/videos/{identificador}/posicao", json={"posicao": 0}).status_code == 204
    # Só o formato combinado: nada de caminhos nem de outro prefixo.
    for errado in ("pc-0123", "pc-0123456789ABCDEF", "xx-0123456789abcdef"):
        assert cliente.get(f"/api/videos/{errado}").status_code == 422


def test_falha_do_banco_vira_uma_mensagem(pasta):
    cliente = com_busca(pasta, ACHADO)
    banco = Banco()
    banco.fechar()
    quebrado = TestClient(criar_app(Transcricoes(pasta=pasta), banco=banco), base_url=BASE, raise_server_exceptions=False)
    resposta = quebrado.get("/api/videos")
    assert resposta.status_code == 500 and "salvar" in resposta.json()["detail"]
    assert cliente.get("/api/videos").status_code == 200


def test_traduz_uma_vez_e_guarda(pasta):
    pedidos = []

    def traduzir(texto):
        pedidos.append(texto)
        return "A chaleira está no fogo."

    cliente = TestClient(
        criar_app(Transcricoes(pasta=pasta), lambda v: Achado(video=v, **ACHADO), tradutor=Tradutor(lambda: traduzir)),
        base_url=BASE,
    )
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    for _ in range(2):
        resposta = cliente.post(f"/api/falas/{fala['id']}/traducao")
        assert resposta.json() == {"traducao": "A chaleira está no fogo."}
    assert pedidos == ["The kettle is on."]
    assert cliente.post("/api/falas/99/traducao").status_code == 404


def test_tradutor_que_nao_carrega_explica_o_motivo(pasta):
    def carregar():
        raise OSError("sem internet")

    cliente = TestClient(
        criar_app(Transcricoes(pasta=pasta), lambda v: Achado(video=v, **ACHADO), tradutor=Tradutor(carregar)),
        base_url=BASE,
    )
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    resposta = cliente.post(f"/api/falas/{fala['id']}/traducao")
    assert resposta.status_code == 503 and "sem internet" in resposta.json()["detail"]


def test_diagnostico_da_tentativa_a_correcao_pela_pessoa(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    errada = {"tipo": "trocada", "posicao": 1, "esperada": "kettle", "digitada": "castle"}
    resposta = cliente.post("/api/tentativas", json=TENTATIVA | {"fala_id": fala["id"], "itens": [errada]}).json()
    assert [erro["diagnostico"] for erro in resposta["erros"]] == [None]
    rodada = TENTATIVA["rodada"]
    medidas = {"repeticoes": 3, "velocidade": 0.5, "traduziu": False}
    erros = cliente.put(f"/api/rodadas/{rodada}/desistencia", json=medidas).json()["erros"]
    assert [erro["diagnostico"] for erro in erros] == ["vocabulario"]
    caminho = f"/api/erros/{erros[0]['id']}/diagnostico"
    assert cliente.put(caminho, json={"tipo": "escuta"}).status_code == 204
    assert cliente.put(caminho, json={"tipo": "outro"}).status_code == 422
    assert cliente.put("/api/erros/999/diagnostico", json={"tipo": "escuta"}).status_code == 404
    assert cliente.put("/api/rodadas/x/desistencia", json=medidas).status_code == 422


def test_a_tentativa_devolve_o_resumo_do_dia(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    assert cliente.get("/api/resumo").json()["hoje"] == 0
    assert cliente.post("/api/tentativas", json=TENTATIVA | {"fala_id": fala["id"]}).json()["resumo"]["hoje"] == 1


def test_fonte_sai_com_o_tipo_certo(cliente):
    assert cliente.get("/fontes/red-hat-mono.woff2").headers["content-type"] == "font/woff2"


# Palavras


def test_pesos_na_ordem_do_pedido_e_conforme_a_situacao(cliente):
    pedido = {"palavras": ["the", "Kettle,", "kettle", "&"], "nivel": "avancado"}
    antes = cliente.post("/api/pesos", json=pedido).json()["pesos"]
    assert len(antes) == 4 and antes[1] == antes[2] > antes[0]
    assert cliente.put("/api/palavras", json={"forma": "kettle", "sabida": True}).status_code == 204
    depois = cliente.post("/api/pesos", json=pedido).json()["pesos"]
    assert depois[0] == antes[0] and depois[1] < antes[1]


def test_nivel_desconhecido_e_recusado(cliente):
    assert cliente.post("/api/pesos", json={"palavras": ["a"], "nivel": "expert"}).status_code == 422


def test_lista_de_palavras_comeca_vazia(cliente):
    assert cliente.get("/api/palavras").json() == []
    assert cliente.get("/palavras.html").status_code == 200


# Caderno


def test_caderno_do_comeco_ao_arquivo(cliente):
    assert cliente.get("/api/caderno").json() == []
    guardar = {"palavras": [{"termo": "give up on", "significado": "desistir de"}, {"termo": "kettle"}]}
    resposta = cliente.post("/api/caderno", json=guardar)
    assert (resposta.status_code, resposta.json()["novas"]) == (201, ["give up on", "kettle"])
    desistir, chaleira = cliente.get("/api/caderno").json()
    assert (desistir["significado"], chaleira["significado"], chaleira["arquivada"]) == ("desistir de", "", False)

    caminho = f"/api/caderno/{chaleira['id']}"
    assert cliente.put(caminho, json={"termo": "kettle", "significado": "chaleira"}).status_code == 204
    assert cliente.put(f"{caminho}/arquivada", json={"arquivada": True}).status_code == 204
    chaleira = cliente.get("/api/caderno").json()[1]
    assert (chaleira["significado"], chaleira["arquivada"]) == ("chaleira", True)


def test_guardar_uma_palavra_da_fala(cliente):
    falas = [{"inicio": 0, "fim": 1, "texto": "He gave up."}]
    video = {"titulo": "T", "canal": "C", "origem": "arquivo", "falas": falas}
    fala = cliente.put("/api/videos/aaaaaaaaaaa/falas", json=video).json()["falas"][0]["id"]
    palavra = {"termo": "gave up", "significado": "", "frase": "He gave up.", "fala_id": fala}
    assert cliente.post("/api/caderno", json={"palavras": [palavra]}).status_code == 201
    (guardada,) = cliente.get("/api/caderno").json()
    assert (guardada["fala_id"], guardada["trecho"], guardada["frase"]) == (fala, "gave up", "He gave up.")


def test_editar_para_uma_palavra_que_ja_esta_no_caderno(cliente):
    cliente.post("/api/caderno", json={"palavras": [{"termo": "kettle"}, {"termo": "teapot"}]})
    numero = cliente.get("/api/caderno").json()[1]["id"]
    resposta = cliente.put(f"/api/caderno/{numero}", json={"termo": "Kettle"})
    assert (resposta.status_code, resposta.json()["detail"]) == (409, "“Kettle” já está no caderno.")


def test_o_que_nao_esta_no_caderno(cliente):
    assert cliente.put("/api/caderno/9", json={"termo": "x"}).status_code == 404
    assert cliente.put("/api/caderno/9/arquivada", json={"arquivada": True}).status_code == 404


@pytest.mark.parametrize("palavras", [[], [{"termo": ""}], [{"termo": " ... "}], [{"termo": "a" * 201}], [{"significado": "x"}]])
def test_anotacao_malformada(cliente, palavras):
    assert cliente.post("/api/caderno", json={"palavras": palavras}).status_code == 422
    assert cliente.get("/api/caderno").json() == []


# Pedidos repetidos e atrasados

PEDIDO = "1" * 8 + "-1111-1111-1111-" + "1" * 12


def test_o_pedido_repetido_recebe_a_mesma_resposta(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    dados = TENTATIVA | {"fala_id": fala["id"]}
    primeira = cliente.post("/api/tentativas", json=dados, headers={"Idempotency-Key": PEDIDO})
    segunda = cliente.post("/api/tentativas", json=dados, headers={"Idempotency-Key": PEDIDO})
    assert (primeira.status_code, segunda.status_code) == (201, 201)
    assert segunda.json() == primeira.json()
    # Sem o identificador, como na página de antes, cada pedido é uma tentativa.
    assert cliente.post("/api/tentativas", json=dados).json()["id"] == primeira.json()["id"] + 1


def test_a_revisao_repetida_recebe_a_mesma_data(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    dados = {"forma": "kettle", "fala_id": fala["id"], "acertou": True, "quase": False, "digitada": "kettle"}
    dados |= {"repeticoes": 1, "velocidade": 1}
    datas = {
        cliente.post("/api/revisao", json=dados, headers={"Idempotency-Key": PEDIDO}).json()["vence_em"] for _ in range(3)
    }
    assert len(datas) == 1


def test_o_que_foi_respondido_ontem_nao_conta_para_hoje(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    resposta = cliente.post("/api/tentativas", json=TENTATIVA | {"fala_id": fala["id"]}, headers={"Atraso": "86400"})
    assert resposta.json()["resumo"]["hoje"] == 0


@pytest.mark.parametrize("cabecalho", [{"Idempotency-Key": "x"}, {"Atraso": "-1"}, {"Atraso": "nan"}, {"Atraso": "1e99"}])
def test_identificador_ou_atraso_malformado(pasta, cabecalho):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    assert cliente.post("/api/tentativas", json=TENTATIVA | {"fala_id": fala["id"]}, headers=cabecalho).status_code == 422


# Revisão


def test_revisao_vazia(cliente):
    assert cliente.get("/api/revisao").json() == {"trechos": [], "total": 0}
    assert cliente.get("/revisao.html").status_code == 200


def test_revisao_de_fala_que_nao_existe(cliente):
    dados = {"forma": "kettle", "fala_id": 9, "acertou": True, "quase": False, "digitada": "kettle"}
    assert cliente.post("/api/revisao", json=dados | {"repeticoes": 1, "velocidade": 1}).status_code == 404
    assert cliente.post("/api/revisao", json=dados | {"repeticoes": -1, "velocidade": 1}).status_code == 422


def test_exporta_para_o_anki_so_o_que_esta_em_estudo(pasta):
    banco = Banco()
    banco.salvar_video("abcdefghijk", "Chá", "", 9.0, True, "autor", [Fala(0, 2, "The kettle and the teapot.")])
    cliente = TestClient(criar_app(Transcricoes(pasta=pasta), banco=banco), base_url=BASE)
    rodada = "0" * 8 + "-0000-0000-0000-" + "0" * 12
    itens = [
        {"tipo": "trocada", "posicao": posicao, "esperada": palavra, "digitada": "zzzzzz"}
        for posicao, palavra in ((1, "kettle"), (4, "teapot."))
    ]
    tentativa = {"fala_id": 1, "rodada": rodada, "modo": "oculto", "corrigir": "enter", "texto": "x", "itens": itens}
    tentativa |= {"com_ajuda": False, "repeticoes": 1, "velocidade": 0.5, "duracao": 1}
    assert cliente.post("/api/tentativas", json=tentativa).status_code == 201
    desistencia = {"repeticoes": 1, "velocidade": 0.5, "traduziu": False}
    assert cliente.put(f"/api/rodadas/{rodada}/desistencia", json=desistencia).status_code == 200
    cliente.put("/api/palavras", json={"forma": "teapot", "sabida": True})
    resposta = cliente.get("/api/anki")
    assert "attachment" in resposta.headers["content-disposition"]
    assert resposta.headers["content-type"] == "text/plain; charset=utf-8"
    assert "typelead-kettle	" in resposta.text and "typelead-teapot" not in resposta.text


def test_corrige_o_texto_da_fala(pasta):
    cliente = com_busca(pasta, ACHADO)
    fala = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    caminho = f"/api/falas/{fala['id']}/texto"
    pedido = {"texto": "  Ooooh   the right   words ", "anuladas": [{"posicao": 0, "palavra": "Ooooh"}]}
    assert cliente.put(caminho, json=pedido).status_code == 204
    corrigida = cliente.post("/api/videos", json=LINK).json()["falas"][0]
    assert (corrigida["texto"], corrigida["anuladas"]) == ("Ooooh the right words", [0])
    assert cliente.put(caminho, json={"texto": "   "}).status_code == 422
    assert cliente.put(caminho, json={"texto": ""}).status_code == 422
    assert cliente.put("/api/falas/999/texto", json={"texto": "x"}).status_code == 404
