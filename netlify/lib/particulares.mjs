// Alta y estado de autos de particulares en la pestaña "Clientes".
import { normalizar } from "./visibles.mjs";

export const ESTADOS = ["Activa", "Apartada", "Vendida"];
export const MAX_FOTOS = 5;

export class DatoInvalido extends Error {}

const texto = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const entero = (v, min, max, nombre) => {
  const n = Number(String(v ?? "").replace(/[$,\s]/g, ""));
  if (String(v ?? "").trim() === "" || !Number.isInteger(n) || n < min || n > max) {
    throw new DatoInvalido(`Revisa el campo ${nombre}.`);
  }
  return n;
};

// Valida el formulario y lo convierte en { "Encabezado de la hoja": valor }.
export function filaDeAuto(auto, fotos, urlBase, hoy) {
  const marca = texto(auto.marca, 30);
  const modelo = texto(auto.modelo, 40);
  if (!marca || !modelo) throw new DatoInvalido("Faltan la marca o el modelo.");
  const anio = entero(auto.anio, 1980, Number(hoy.slice(0, 4)) + 1, "Año");

  const validas = (Array.isArray(fotos) ? fotos : []).filter(
    (u) => typeof u === "string" && u.startsWith(`${urlBase}/api/foto/`) && /\/[0-9a-f-]{36}\.jpg$/.test(u)
  );
  if (!validas.length) throw new DatoInvalido("Agrega al menos una foto.");
  if (validas.length > MAX_FOTOS) throw new DatoInvalido(`Máximo ${MAX_FOTOS} fotos.`);

  const fila = {
    "Título": [marca, modelo, anio, texto(auto.version, 60)].filter(Boolean).join(" "),
    "Precio (MXN)": entero(auto.precio, 1000, 100000000, "Precio"),
    "Km": entero(auto.km, 0, 2000000, "Kilómetros"),
    "Estado": "Activa",
    "Fecha de alta": hoy,
    "Forma de pago": texto(auto.pago, 40) || "Contado",
    "Notas internas": texto(auto.notas, 500),
    "Motor": texto(auto.motor, 20),
    "Transmisión": texto(auto.transmision, 20),
    "Pasajeros": texto(auto.pasajeros, 2).replace(/\D/g, ""),
  };
  for (let i = 0; i < MAX_FOTOS; i++) fila[`Foto ${i + 1}`] = validas[i] || "";
  return fila;
}

const celda = (v) => ({ userEnteredValue: typeof v === "number" ? { numberValue: v } : { stringValue: String(v) } });
const escribir = (sheetId, fila, columna, valor) => ({
  updateCells: { start: { sheetId, rowIndex: fila, columnIndex: columna }, rows: [{ values: [celda(valor)] }], fields: "userEnteredValue" },
});

// Peticiones para agregar el auto debajo del último. Los textos van como texto, nunca como fórmula.
export function peticionesDeAlta(filas, hoja, nuevo) {
  const encabezados = [...(filas[0] || [])];
  if (!encabezados.some((h) => normalizar(h) === "titulo")) throw new Error('La pestaña "Clientes" no tiene la columna "Título"');

  const peticiones = [];
  const columnasNuevas = [];
  const columna = (nombre) => {
    let i = encabezados.findIndex((h) => normalizar(h) === normalizar(nombre));
    if (i === -1) {
      i = encabezados.push(nombre) - 1;
      columnasNuevas.push([i, nombre]);
    }
    return i;
  };

  const destino = Math.max(1, filas.length);
  const valores = Object.entries(nuevo)
    .filter(([, v]) => v !== "")
    .map(([nombre, v]) => [columna(nombre), v]);

  if (encabezados.length > hoja.columnas) {
    peticiones.push({ appendDimension: { sheetId: hoja.sheetId, dimension: "COLUMNS", length: encabezados.length - hoja.columnas } });
  }
  if (destino >= hoja.filas) {
    peticiones.push({ appendDimension: { sheetId: hoja.sheetId, dimension: "ROWS", length: destino + 1 - hoja.filas } });
  }
  columnasNuevas.forEach(([i, nombre]) => peticiones.push(escribir(hoja.sheetId, 0, i, nombre)));
  valores.forEach(([i, v]) => peticiones.push(escribir(hoja.sheetId, destino, i, v)));
  return peticiones;
}

export function listaDeParticulares(filas) {
  const enc = (filas[0] || []).map(normalizar);
  const col = (n) => enc.indexOf(normalizar(n));
  return filas
    .map((f, i) => ({
      fila: i,
      titulo: String(f[col("Título")] ?? "").trim(),
      precio: Number(f[col("Precio (MXN)")]) || null,
      estado: String(f[col("Estado")] ?? "").trim() || "Activa",
      foto: String(f[col("Foto 1")] ?? ""),
    }))
    .filter((a) => a.fila > 0 && a.titulo && normalizar(a.estado) !== "ejemplo")
    .reverse();
}

// Cambia el estado verificando que la fila siga siendo el mismo auto.
export function peticionesDeEstado(filas, hoja, { fila, titulo, estado }) {
  const auto = listaDeParticulares(filas).find((a) => a.fila === fila && a.titulo === titulo);
  if (!auto) throw new DatoInvalido("La lista cambió. Recarga la página.");
  if (!ESTADOS.includes(estado)) throw new DatoInvalido("Estado no válido.");
  const columna = filas[0].map(normalizar).indexOf("estado");
  return [escribir(hoja.sheetId, fila, columna, estado)];
}
