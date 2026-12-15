import { getStore } from "@netlify/blobs";
import { purgeCache } from "@netlify/functions";
import { descargarStellantis, ENCABEZADOS_STELLANTIS, filaStellantis } from "./fuente-stellantis.mjs";

const CLAVE = "stellantis-zaragoza";
const CLAVE_CORRIDA = CLAVE + "-corrida";
const CACHE_MS = 5 * 60_000;
const fechaCDMX = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City" });
let cache = { filas: [], vence: 0 };

function store(signal) {
  return getStore({
    name: "fuentes",
    consistency: "strong",
    fetch: (url, opciones) => fetch(url, { ...opciones, signal }),
  });
}

export function normalizarMotoresStellantis(filas) {
  const [encabezados, ...autos] = filas;
  const columna = encabezados?.indexOf("Motor") ?? -1;
  if (columna === -1) return filas;
  return [encabezados, ...autos.map((fila) => {
    const motor = String(fila[columna] ?? "");
    if (!/\b0\s+cilindros?\b/i.test(motor)) return fila;
    const litros = motor.match(/\b(\d+(?:[.,]\d+)?)\s*l(?:itros?)?\b/i);
    const corregida = [...fila];
    corregida[columna] = litros ? litros[1] + " L" : "";
    return corregida;
  })];
}

export async function leerFilasStellantis() {
  if (Date.now() < cache.vence) return cache.filas;
  try {
    const copia = await store(AbortSignal.timeout(2_000)).get(CLAVE, { type: "json" });
    if (copia && (!Array.isArray(copia.filas) || !copia.filas.every(Array.isArray))) {
      throw new Error("Formato de inventario inválido");
    }
    cache = {
      filas: normalizarMotoresStellantis(copia?.filas || []),
      vence: Date.now() + (copia ? CACHE_MS : 30_000),
    };
    return cache.filas;
  } catch (error) {
    console.warn("No se pudo leer la copia de Stellantis:", error.message);
    return [];
  }
}

export function crearCopiaStellantis(autos, anterior, ahora) {
  const historial = { ...anterior?.historial };
  const fecha = fechaCDMX.format(ahora);
  const filas = autos.map((auto) => {
    const id = "SZ" + auto.id;
    const previo = historial[id];
    const primeraVezVisto = previo?.primeraVezVisto || fecha;
    const tienePrecio = auto.precio > 0;
    const precio = tienePrecio ? auto.precio : previo?.precio ?? null;
    let precioAnterior = previo?.precioAnterior ?? null;
    if (previo?.precio > 0 && tienePrecio && precio !== previo.precio) {
      precioAnterior = precio < previo.precio ? previo.precio : null;
    }
    const version = auto.version || previo?.version || "";
    const motor = auto.motor || previo?.motor || "";
    historial[id] = { primeraVezVisto, precio, precioAnterior, version, motor };
    return filaStellantis({ ...auto, version, motor }, primeraVezVisto, tienePrecio ? precioAnterior : null);
  });
  return { actualizado: ahora.toISOString(), filas: [ENCABEZADOS_STELLANTIS, ...filas], historial };
}

export async function actualizarStellantis() {
  const inicio = Date.now();
  const blobs = store(AbortSignal.timeout(23_000));
  const corrida = await blobs.getWithMetadata(CLAVE_CORRIDA, { type: "json" });
  if (corrida?.data?.vence > inicio) return { enCurso: true };
  // El ETag evita que el botón y la tarea programada lean la agencia al mismo tiempo.
  const bloqueo = await blobs.setJSON(CLAVE_CORRIDA, { vence: inicio + 30_000 },
    corrida?.etag ? { onlyIfMatch: corrida.etag } : { onlyIfNew: true });
  if (!bloqueo.modified) return { enCurso: true };

  try {
    const anterior = await blobs.get(CLAVE, { type: "json" });
    // Se reserva tiempo para publicar aun cuando alguna ficha se demore.
    const autos = await descargarStellantis({
      signal: AbortSignal.timeout(Math.max(0, inicio + 17_000 - Date.now())),
    });
    const copia = crearCopiaStellantis(autos, anterior, new Date());
    await blobs.setJSON(CLAVE, copia);
    cache.vence = 0;

    let alInstante = true;
    let espera;
    try {
      await Promise.race([
        purgeCache({ tags: ["autos"] }),
        new Promise((_, rechazar) => {
          espera = setTimeout(() => rechazar(new Error("Tiempo de espera agotado")), Math.max(0, inicio + 23_000 - Date.now()));
        }),
      ]);
    } catch (error) {
      console.warn("Stellantis se guardó, pero no se pudo borrar la caché:", error.message);
      alInstante = false;
    } finally {
      clearTimeout(espera);
    }
    return { autos: autos.length, fichas: autos.filter((auto) => auto.motor || auto.version).length, alInstante };
  } finally {
    if (bloqueo.etag) {
      await blobs.setJSON(CLAVE_CORRIDA, { vence: 0 }, { onlyIfMatch: bloqueo.etag }).catch((error) => {
        console.warn("No se pudo liberar la corrida de Stellantis:", error.message);
      });
    }
  }
}
