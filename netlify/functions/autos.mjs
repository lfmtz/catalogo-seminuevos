// GET /api/autos → lista de autos activos.
// Por defecto el catálogo es de acceso libre (el link abre directo).
// Para volver a pedir código: en Netlify, variable PEDIR_CODIGO = si (y CODIGO_ACCESO con el código).
import { sesionValida, json } from "../lib/sesion.mjs";
import { leerHoja } from "../lib/google.mjs";
import { filasAAutos, letrasDeCuentas, unirFilasAgencia } from "../lib/autos.mjs";
import { leerFilasStellantis } from "../lib/inventario-stellantis.mjs";
import { estaVisible, nombreDeCuenta, SIN_CUENTA } from "../lib/visibles.mjs";

const ID_HOJA_DEFAULT = "16yCHGb2Fn1t0cWDZOZrOQ9xoRavgGV3opocBjbtC0zU";
const CACHE_MS = 5 * 60 * 1000; // la hoja cambia una vez al día; 5 min de caché basta

let cache = { agencia: null, hora: 0 };

const pideCodigo = () => ["si", "sí", "true", "1"].includes(String(process.env.PEDIR_CODIGO || "").trim().toLowerCase());

export default async (req) => {
  const conCodigo = pideCodigo();
  if (conCodigo && !sesionValida(req)) return json({ error: "Necesitas el código de acceso" }, 401);

  try {
    const idHoja = process.env.SHEET_ID || ID_HOJA_DEFAULT;
    if (!cache.agencia || Date.now() - cache.hora > CACHE_MS) {
      // Pestaña de Mercado Libre (obligatoria)
      cache = { agencia: await leerHoja(idHoja, `${process.env.SHEET_TAB || "Hoja 1"}!A1:Z500`), hora: Date.now() };
    }
    const stellantis = leerFilasStellantis();
    // Pestaña de autos de particulares: sin caché, para que lo subido en /admin salga enseguida.
    const clientes = await leerHoja(idHoja, `${process.env.SHEET_TAB_CLIENTES || "Clientes"}!A1:Z300`).catch((e) => {
      console.warn("Pestaña de clientes no disponible:", e.message);
      return [];
    });
    // La pestaña "Cuentas" se lee cada vez (sin caché) para que lo apagado en /admin se aplique ya.
    // Si falla la lectura se responde error: es preferible a mostrar una agencia apagada.
    const cuentas = await leerHoja(idHoja, "Cuentas!A1:Z100").catch((e) => {
      if (e.codigo === "hoja_400") return []; // la pestaña no existe: se muestra todo
      throw e;
    });
    const letras = letrasDeCuentas(cuentas);
    // Los autos ocultos se quitan aquí, en el servidor: nunca llegan al navegador.
    // Los campos internos "fila" y "cuenta" tampoco se mandan.
    const agencia = unirFilasAgencia(cache.agencia, await stellantis,
      (cuenta) => estaVisible(cuentas, String(cuenta || "").trim() || SIN_CUENTA));
    const autos = [...filasAAutos(agencia, "agencia", letras), ...filasAAutos(clientes, "cliente")]
      .filter((a) => estaVisible(cuentas, nombreDeCuenta(a)))
      .map(({ fila, cuenta, ...a }) => ({ ...a, orden: fila }));
    const cuerpo = { autos, actualizado: new Date(cache.hora).toISOString(), conCodigo };
    if (conCodigo) return json(cuerpo); // con código: cada respuesta es privada, sin caché

    // Acceso libre: la respuesta es igual para todos → la guarda la red de Netlify (CDN).
    // 5 min "fresca"; después se sirve la copia guardada al instante mientras se renueva en segundo plano.
    // Así casi ningún cliente espera a que se lea Google Sheets.
    return json(cuerpo, 200, {
      "Cache-Control": "public, max-age=60",
      "Netlify-CDN-Cache-Control": "public, durable, s-maxage=300, stale-while-revalidate=86400",
      "Netlify-Cache-Tag": "autos", // el panel /admin borra esta copia al guardar
    });
  } catch (e) {
    console.error(e);
    // El código corto ayuda a diagnosticar sin exponer datos sensibles.
    return json({ error: "No se pudo cargar el inventario", codigo: e.codigo || "desconocido" }, 502);
  }
};

export const config = { path: "/api/autos" };
