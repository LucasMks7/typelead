// Que vídeo a aba mostra. Só o YouTube no computador: é onde o painel trabalha.

const ID = /^[A-Za-z0-9_-]{11}$/;

/** O identificador do vídeo aberto em `endereco`, ou null se não houver um. */
export function idDoVideo(endereco) {
  let url;
  try {
    url = new URL(endereco);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "www.youtube.com") return null;
  const [, primeiro, segundo] = url.pathname.split("/");
  const candidato = primeiro === "watch" ? url.searchParams.get("v") : ["shorts", "live"].includes(primeiro) ? segundo : null;
  return candidato && ID.test(candidato) ? candidato : null;
}
