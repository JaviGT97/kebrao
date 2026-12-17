function buscarOyentes(datos) {
  if (!datos || typeof datos !== "object") return null;
  const claves = ["listeners", "currentlisteners", "listener_count", "oyentes"];
  for (const clave of claves) {
    const valor = datos[clave];
    if (typeof valor === "number" && Number.isFinite(valor)) return Math.round(valor);
    if (typeof valor === "string" && /^\d+$/.test(valor)) return parseInt(valor, 10);
    if (valor && typeof valor === "object") {
      const dentro = buscarOyentes(valor);
      if (dentro !== null) return dentro;
    }
  }
  for (const valor of Object.values(datos)) {
    if (valor && typeof valor === "object") {
      const dentro = buscarOyentes(valor);
      if (dentro !== null) return dentro;
    }
  }
  return null;
}

export async function onRequestGet(contexto) {
  const destino = contexto.env.EMISION_URL;
  const cabeceras = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=20"
  };
  if (!destino) {
    return new Response(JSON.stringify({ oyentes: null }), { status: 200, headers: cabeceras });
  }
  let origen;
  try {
    origen = new URL(destino).origin;
  } catch (_) {
    return new Response(JSON.stringify({ oyentes: null }), { status: 200, headers: cabeceras });
  }
  const rutas = ["/status-json.xsl", "/stats?json=1", "/api/nowplaying"];
  for (const ruta of rutas) {
    try {
      const respuesta = await fetch(origen + ruta, {
        headers: { "User-Agent": "KEBRAO" },
        redirect: "follow"
      });
      if (!respuesta.ok) continue;
      const datos = await respuesta.json();
      const oyentes = buscarOyentes(datos);
      if (oyentes !== null) {
        return new Response(JSON.stringify({ oyentes }), { status: 200, headers: cabeceras });
      }
    } catch (_) {}
  }
  return new Response(JSON.stringify({ oyentes: null }), { status: 200, headers: cabeceras });
}
