function numero(valor) {
  if (typeof valor === "number" && Number.isFinite(valor)) return Math.round(valor);
  if (typeof valor === "string" && /^\d+$/.test(valor)) return parseInt(valor, 10);
  return null;
}

function oyentesDeFuente(fuente) {
  if (!fuente || typeof fuente !== "object") return null;
  for (const clave of ["listeners", "currentlisteners", "listener_count", "oyentes"]) {
    const valor = numero(fuente[clave]);
    if (valor !== null) return valor;
  }
  return null;
}

function buscarOyentes(datos) {
  if (!datos || typeof datos !== "object") return null;
  const fuentes = datos.icestats && datos.icestats.source;
  if (fuentes) {
    const lista = Array.isArray(fuentes) ? fuentes : [fuentes];
    let suma = 0;
    let encontrado = false;
    for (const fuente of lista) {
      const valor = oyentesDeFuente(fuente);
      if (valor !== null) {
        suma += valor;
        encontrado = true;
      }
    }
    if (encontrado) return suma;
  }
  let maximo = null;
  const recorrer = nodo => {
    if (!nodo || typeof nodo !== "object") return;
    const valor = oyentesDeFuente(nodo);
    if (valor !== null && (maximo === null || valor > maximo)) maximo = valor;
    for (const hijo of Object.values(nodo)) recorrer(hijo);
  };
  recorrer(datos);
  return maximo;
}

export async function onRequestGet(contexto) {
  const destino = contexto.env.EMISION_URL;
  const cabeceras = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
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
