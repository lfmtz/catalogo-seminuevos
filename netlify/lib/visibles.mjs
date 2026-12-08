// Qué cuentas de agencia (y particulares) se muestran en el catálogo.
// El ajuste vive en la pestaña "Cuentas", columna "Mostrar" (Sí / No).
//
// Reglas:
//  - Si la columna "Mostrar" todavía no existe, se muestra todo (como antes de tener panel).
//  - Si ya existe, una cuenta nueva o con la celda vacía queda APAGADA hasta encenderla en /admin.
//  - "Particulares" (pestaña Clientes) se muestra salvo que diga "No".

export const PARTICULARES = "Particulares";
export const SIN_CUENTA = "Sin cuenta";

export const normalizar = (t) =>
  String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const si = (v) => ["si", "true", "1", "x", "verdadero"].includes(normalizar(v));
const no = (v) => ["no", "false", "0", "falso"].includes(normalizar(v));

export const nombreDeCuenta = (auto) =>
  auto.origen === "cliente" ? PARTICULARES : String(auto.cuenta || "").trim() || SIN_CUENTA;

export function columnas(filas) {
  const enc = (filas[0] || []).map(normalizar);
  return {
    nombre: enc.findIndex((h) => h.startsWith("cuenta")),
    mostrar: enc.findIndex((h) => h === "mostrar"),
  };
}

// Fila (índice dentro de `filas`) que corresponde a una cuenta. Primero nombre exacto;
// si no, un nombre más largo que empiece igual ("Grupo Kasa Automotriz" = "Grupo Kasa").
export function filaDeCuenta(filas, cuenta) {
  const { nombre } = columnas(filas);
  if (nombre === -1) return -1;
  const buscado = normalizar(cuenta);
  const nombres = filas.map((f, i) => (i === 0 ? "" : normalizar(f[nombre])));
  const exacta = nombres.indexOf(buscado);
  return exacta !== -1 ? exacta : nombres.findIndex((n) => n.startsWith(buscado + " "));
}

export function estaVisible(filas, cuenta) {
  const { mostrar } = columnas(filas);
  if (mostrar === -1) return true;
  const i = filaDeCuenta(filas, cuenta);
  const valor = i === -1 ? "" : filas[i][mostrar];
  return cuenta === PARTICULARES ? !no(valor) : si(valor);
}

// Peticiones para spreadsheets.batchUpdate que guardan los interruptores.
// Solo escribe en la columna "Mostrar" y, para cuentas que no estaban listadas, su nombre.
export function peticionesDeGuardado(filas, hoja, cambios) {
  let { nombre, mostrar } = columnas(filas);
  if (nombre === -1) throw new Error('La pestaña "Cuentas" no tiene la columna "Cuenta"');

  const peticiones = [];
  const celda = (fila, col, texto) =>
    peticiones.push({
      updateCells: {
        start: { sheetId: hoja.sheetId, rowIndex: fila, columnIndex: col },
        rows: [{ values: [{ userEnteredValue: { stringValue: texto } }] }],
        fields: "userEnteredValue",
      },
    });

  const nuevaColumna = mostrar === -1;
  if (nuevaColumna) mostrar = Math.max(0, ...filas.map((f) => f.length));

  let siguiente = filas.length;
  const escrituras = [];
  for (const [cuenta, visible] of Object.entries(cambios)) {
    let i = filaDeCuenta(filas, cuenta);
    if (i === -1) {
      i = siguiente++;
      escrituras.push([i, nombre, cuenta]);
    }
    escrituras.push([i, mostrar, visible ? "Sí" : "No"]);
  }

  // La pestaña puede no tener columnas o filas suficientes: se agregan antes de escribir.
  if (mostrar >= hoja.columnas) {
    peticiones.push({ appendDimension: { sheetId: hoja.sheetId, dimension: "COLUMNS", length: mostrar + 1 - hoja.columnas } });
  }
  if (siguiente > hoja.filas) {
    peticiones.push({ appendDimension: { sheetId: hoja.sheetId, dimension: "ROWS", length: siguiente - hoja.filas } });
  }
  if (nuevaColumna) celda(0, mostrar, "Mostrar");
  escrituras.forEach(([f, c, t]) => celda(f, c, t));
  return peticiones;
}
