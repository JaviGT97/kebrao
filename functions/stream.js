export async function onRequestGet(contexto) {
  const destino = contexto.env.EMISION_URL;
  if (!destino) {
    return new Response("Emisión no configurada", { status: 503 });
  }
  const respuesta = await fetch(destino, {
    headers: { "Icy-MetaData": "0", "User-Agent": "KEBRAO" },
    redirect: "follow"
  });
  if (!respuesta.ok || !respuesta.body) {
    return new Response("Emisión no disponible", { status: 502 });
  }
  const cabeceras = new Headers();
  cabeceras.set("Content-Type", respuesta.headers.get("Content-Type") || "audio/mpeg");
  cabeceras.set("Access-Control-Allow-Origin", "*");
  cabeceras.set("Cache-Control", "no-store");
  cabeceras.set("X-Content-Type-Options", "nosniff");
  return new Response(respuesta.body, { status: 200, headers: cabeceras });
}

export async function onRequestHead(contexto) {
  const respuesta = await onRequestGet(contexto);
  // Cerrar la conexión con la emisión: sin esto queda abierta y consumiendo hasta que caduque
  try { await respuesta.body?.cancel(); } catch (_) {}
  return new Response(null, { status: respuesta.status, headers: respuesta.headers });
}
