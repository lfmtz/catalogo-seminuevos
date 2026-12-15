// Panel de administrador.
//   GET  /api/admin                              → cuentas, cuántos autos tienen y si se muestran
//   POST /api/admin {accion:"entrar", clave}     → abre sesión
//   POST /api/admin {accion:"guardar", cambios}  → { "Grupo Kasa": false, ... }
//   POST /api/admin {accion:"actualizar-stellantis"} → actualiza el inventario de la agencia
//   POST /api/admin {accion:"salir"}
import { purgeCache } from "@netlify/functions";
import { claveAdminValida, crearCookieAdmin, borrarCookieAdmin, sesionAdminValida, json } from "../lib/sesion.mjs";
import { leerHoja, datosDePestana, actualizarHoja } from "../lib/google.mjs";
import { filasAAutos, unirFilasAgencia } from "../lib/autos.mjs";
import { actualizarStellantis, leerFilasStellantis } from "../lib/inventario-stellantis.mjs";
import { CUENTA_STELLANTIS } from "../lib/fuente-stellantis.mjs";
import { estaVisible, filaDeCuenta, nombreDeCuenta, peticionesDeGuardado, PARTICULARES, SIN_CUENTA } from "../lib/visibles.mjs";

const ID_HOJA_DEFAULT = "16yCHGb2Fn1t0cWDZOZrOQ9xoRavgGV3opocBjbtC0zU";
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const idHoja = () => process.env.SHEET_ID || ID_HOJA_DEFAULT;
const leerCuentas = () => leerHoja(idHoja(), "Cuentas!A1:Z100");

async function resumen(cuentas) {
  const [agencia, clientes, stellantis] = await Promise.all([
    leerHoja(idHoja(), `${process.env.SHEET_TAB || "Hoja 1"}!A1:Z500`),
    leerHoja(idHoja(), `${process.env.SHEET_TAB_CLIENTES || "Clientes"}!A1:Z300`).catch(() => []),
    leerFilasStellantis(),
  ]);
  const filas = unirFilasAgencia(agencia, stellantis,
    (cuenta) => estaVisible(cuentas, String(cuenta || "").trim() || SIN_CUENTA));
  const total = new Map();
  if (filaDeCuenta(cuentas, CUENTA_STELLANTIS) !== -1) total.set(CUENTA_STELLANTIS, 0);
  filasAAutos(filas, "agencia").forEach((a) => total.set(nombreDeCuenta(a), (total.get(nombreDeCuenta(a)) || 0) + 1));
  total.set(PARTICULARES, filasAAutos(clientes, "cliente").length);
  return [...total].map(([nombre, autos]) => ({ nombre, autos, visible: estaVisible(cuentas, nombre) }));
}

export default async (req) => {
  try {
    if (req.method === "GET") {
      if (!sesionAdminValida(req)) return json({ error: "Escribe tu clave" }, 401);
      return json({ cuentas: await resumen(await leerCuentas()) });
    }
    if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
    // Solo se aceptan peticiones JSON hechas desde la propia página.
    const origen = req.headers.get("origin");
    if (origen && new URL(origen).host !== new URL(req.url).host) return json({ error: "Origen no permitido" }, 403);
    if (!String(req.headers.get("content-type")).includes("application/json")) return json({ error: "Solicitud inválida" }, 400);

    const cuerpo = await req.json().catch(() => null);
    if (!cuerpo) return json({ error: "Solicitud inválida" }, 400);

    if (cuerpo.accion === "entrar") {
      if (!claveAdminValida(cuerpo.clave)) {
        await pausa(1500); // frena intentos de adivinar la clave
        return json({ error: "Clave incorrecta" }, 401);
      }
      return json({ ok: true }, 200, { "Set-Cookie": crearCookieAdmin() });
    }
    if (cuerpo.accion === "salir") return json({ ok: true }, 200, { "Set-Cookie": borrarCookieAdmin() });

    if (!sesionAdminValida(req)) return json({ error: "Tu sesión venció. Escribe tu clave otra vez." }, 401);
    if (cuerpo.accion === "actualizar-stellantis") {
      try {
        const resultado = await actualizarStellantis();
        if (resultado.enCurso) return json({ error: "Stellantis ya se está actualizando." }, 409);
        return json({ ok: true, ...resultado });
      } catch (error) {
        console.error("Falló la actualización manual de Stellantis:", error.message);
        return json({ error: "No se pudo actualizar Stellantis. Se conserva la última copia." }, 502);
      }
    }
    if (cuerpo.accion !== "guardar") return json({ error: "Acción desconocida" }, 400);

    // Solo se aceptan nombres de cuentas que existen en la hoja y valores Sí/No.
    const cuentas = await leerCuentas();
    const actuales = await resumen(cuentas);
    const pedido = cuerpo.cambios || {};
    // Se guardan todas las cuentas, no solo la que cambió: así, al crear la columna "Mostrar",
    // las que ya estaban visibles no quedan apagadas por tener la celda vacía.
    const cambios = Object.fromEntries(
      actuales.map((c) => [c.nombre, typeof pedido[c.nombre] === "boolean" ? pedido[c.nombre] : c.visible])
    );
    const hoja = await datosDePestana(idHoja(), "Cuentas");
    await actualizarHoja(idHoja(), peticionesDeGuardado(cuentas, hoja, cambios));

    let alInstante = true;
    try {
      await purgeCache({ tags: ["autos"] });
    } catch (e) {
      console.warn("No se pudo borrar la copia guardada:", e.message);
      alInstante = false;
    }
    return json({ ok: true, alInstante, cuentas: actuales.map((c) => ({ ...c, visible: cambios[c.nombre] })) });
  } catch (e) {
    console.error(e);
    const mensaje =
      e.codigo === "escritura_403"
        ? 'No se pudo guardar: en la hoja, cambia la cuenta de servicio de "Lector" a "Editor".'
        : /ADMIN_CLAVE|SESSION_SECRET/.test(e.message)
          ? "El panel no está configurado todavía: revisa ADMIN_CLAVE en Netlify."
          : "Algo falló. Intenta de nuevo en un momento.";
    return json({ error: mensaje, codigo: e.codigo || "desconocido" }, 502);
  }
};

export const config = { path: "/api/admin" };
