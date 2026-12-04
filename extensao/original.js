// Roda no mundo da própria página do YouTube (o content script não enxerga o
// player). Só age quando a prática pede: troca a dublagem automática, que o YouTube
// escolhe pelo idioma do navegador, pelo áudio original do vídeo.
//
// getAvailableAudioTracks e setAudioTrack não são documentados e podem mudar.
// O resultado volta num atributo do <html>, que os dois mundos enxergam.

(() => {
  const PEDIDO = "typelead:audio-original";

  /** Os dados da faixa ficam num campo de nome minificado; acha pelo conteúdo. */
  function dados(faixa) {
    for (const valor of Object.values(faixa ?? {})) {
      if (valor && typeof valor === "object" && "isAutoDubbed" in valor) return valor;
    }
    return null;
  }

  /** O id leva, em base64, se a faixa é original ou dublada ("acont"). */
  function tipoNoId(faixa) {
    try {
      const parte = String(faixa.id).split(";")[1].replace(/-/g, "+").replace(/_/g, "/");
      const texto = atob(parte + "=".repeat((4 - (parte.length % 4)) % 4));
      if (texto.includes("original")) return "original";
      if (texto.includes("dubbed")) return "dublada";
    } catch {
      // Outro formato: decide só pelos dados.
    }
    return null;
  }

  const ehOriginal = (faixa) => tipoNoId(faixa) === "original";
  const ehDublada = (faixa) => tipoNoId(faixa) === "dublada" || dados(faixa)?.isAutoDubbed === true;

  function escolherOriginal() {
    const player = document.getElementById("movie_player");
    const faixas = player?.getAvailableAudioTracks?.() ?? [];
    if (faixas.length < 2) return "unica";
    // A dublagem também pode ser do próprio autor, sem ser automática: vale a original.
    const original = faixas.find(ehOriginal) ?? faixas.find((faixa) => !ehDublada(faixa));
    if (!original) return "sem-original";
    if (player.getAudioTrack?.()?.id === original.id) return "original";
    player.setAudioTrack(original);
    return "trocada";
  }

  document.addEventListener(PEDIDO, () => {
    let resultado;
    try {
      resultado = escolherOriginal();
    } catch {
      resultado = "falhou";
    }
    document.documentElement.dataset.typeleadAudio = resultado;
  });
})();
