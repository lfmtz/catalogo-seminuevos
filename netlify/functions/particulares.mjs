// Autos de particulares (solo con sesión de administrador).
//   GET  /api/admin/autos                                  → lista
//   POST /api/admin/autos {accion:"foto", datos}           → guarda una foto JPEG (base64)
//   POST /api/admin/autos {accion:"alta", auto, fotos}     → agrega el auto a "Clientes"
//   POST /api/admin/autos {accion:"estado", fila, titulo, estado}
import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { purgeCache } from "@netlify/functions";
import { sesionAdminValida, json } from "../lib/sesion.mjs";
import { leerHoja, datosDePestana, actualizarHoja } from "../lib/google.mjs";
import { estaVisible, PARTICULARES } from "../lib/visibles.mjs";
import { DatoInvalido, filaDeAuto, peticionesDeAlta, peticionesDeEstado, listaDeParticulares } from "../lib/particulares.mjs";

const ID_HOJA_DEFAULT = "16yCHGb2Fn1t0cWDZOZrOQ9xoRavgGV3opocBjbtC0zU";
const MAX_BYTES = 2 * 1024 * 1024;
const idHoja = () => process.env.SHEET_ID || ID_HOJA_DEFAULT;
const pestana = () => process.env.SHEET_TAB_CLIENTES || "Clientes";
const leerClientes = () => leerHoja(idHoja(), `${pestana()}!A1:Z300`);
const hoyMx = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());

async function publicar() {
  try {
    await purgeCache({ tags: ["autos"] });
    return true;
  } catch (e) {
    console.warn("No se pudo borrar la copia guardada:", e.message);
    return false;
  }
}

export default async (req) => {
  try {
    if (!sesionAdminValida(req)) return json({ error: "Tu sesión venció. Entra otra vez en /admin." }, 401);
    const urlBase = new URL(req.url).origin;

    if (req.method === "GET") {
      const [filas, cuentas] = await Promise.all([leerClientes(), leerHoja(idHoja(), "Cuentas!A1:Z100")]);
      return json({ autos: listaDeParticulares(filas), visibles: estaVisible(cuentas, PARTICULARES) });
    }
    if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
    const origen = req.headers.get("origin");
    if (origen && new URL(origen).host !== new URL(req.url).host) return json({ error: "Origen no permitido" }, 403);
    if (!String(req.headers.get("content-type")).includes("application/json")) return json({ error: "Solicitud inválida" }, 400);
    const cuerpo = await req.json().catch(() => null);
    if (!cuerpo) return json({ error: "Solicitud inválida" }, 400);

    if (cuerpo.accion === "foto") {
      const bytes = Buffer.from(String(cuerpo.datos || ""), "base64");
      // Solo se aceptan imágenes JPEG de tamaño razonable.
      if (bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new DatoInvalido("Esa foto no se pudo leer.");
      if (bytes.length > MAX_BYTES) throw new DatoInvalido("La foto pesa demasiado.");
      const nombre = `${randomUUID()}.jpg`;
      await getStore("fotos").set(nombre, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
      return json({ url: `${urlBase}/api/foto/${nombre}` });
    }

    const filas = await leerClientes();
    const hoja = await datosDePestana(idHoja(), pestana());
    if (cuerpo.accion === "alta") {
      const nuevo = filaDeAuto(cuerpo.auto || {}, cuerpo.fotos, urlBase, hoyMx());
      await actualizarHoja(idHoja(), peticionesDeAlta(filas, hoja, nuevo));
      return json({ ok: true, titulo: nuevo["Título"], alInstante: await publicar() });
    }
    if (cuerpo.accion === "estado") {
      await actualizarHoja(idHoja(), peticionesDeEstado(filas, hoja, cuerpo));
      return json({ ok: true, alInstante: await publicar() });
    }
    return json({ error: "Acción desconocida" }, 400);
  } catch (e) {
    if (e instanceof DatoInvalido) return json({ error: e.message }, 400);
    console.error(e);
    const mensaje =
      e.codigo === "escritura_403"
        ? 'No se pudo guardar: en la hoja, la cuenta de servicio debe ser "Editor".'
        : "Algo falló. Intenta de nuevo en un momento.";
    return json({ error: mensaje, codigo: e.codigo || "desconocido" }, 502);
  }
};

export const config = { path: "/api/admin/autos" };
