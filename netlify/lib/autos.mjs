// Convierte las filas del Sheet en autos listos para mostrar.
// Las columnas se buscan por NOMBRE de encabezado, así que el orden puede cambiar sin romper nada.
import { tipoVehiculo } from "./tipos.mjs";
import { motorDe, transmisionDe, pasajerosDe, financiamientoDe } from "./ficha.mjs";

// Marcas con escritura especial (la primera palabra del título es la marca).
const MARCAS_ESPECIALES = {
  ram: "RAM",
  mg: "MG",
  seat: "SEAT",
  cupra: "CUPRA",
  bmw: "BMW",
  "mercedes-benz": "Mercedes-Benz",
  "mercedes": "Mercedes-Benz",
  "land": "Land Rover",
  gmc: "GMC",
  byd: "BYD",
  jac: "JAC",
  baic: "BAIC",
  gwm: "GWM",
};

const normalizar = (t) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

function buscarColumna(encabezados, ...candidatos) {
  const norm = encabezados.map(normalizar);
  for (const c of candidatos) {
    const i = norm.findIndex((h) => h === c || h.startsWith(c));
    if (i !== -1) return i;
  }
  return -1;
}

function numero(v) {
  if (typeof v === "number") return v;
  const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && String(v ?? "").trim() !== "" ? n : null;
}

// Fechas: acepta "2026-11-23", "23/11/2026" o número de serie de Sheets.
function fecha(v) {
  if (typeof v === "number") return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const t = String(v ?? "").trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}

function urlFoto(v) {
  const t = String(v ?? "").trim();
  // Solo enlaces https; cualquier otra cosa se descarta.
  if (!/^https:\/\/[^\s"'<>]+$/i.test(t)) return null;

  // Links de Google Drive ("Compartir → Cualquier persona con el enlace") → imagen directa.
  // Acepta .../file/d/ID/view, .../open?id=ID y .../uc?id=ID
  const drive =
    t.match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]{10,})/) ||
    t.match(/^https:\/\/drive\.google\.com\/(?:open|uc)\?(?:.*&)?id=([\w-]{10,})/);
  if (drive) return `https://drive.google.com/thumbnail?id=${drive[1]}&sz=w1600`;
  return t;
}

// Pone primero la foto elegida como portada (columna "Foto portada", número 1–5) y quita vacías.
function ordenarFotos(fotos, portada) {
  const lista = [...fotos];
  if (portada >= 1 && portada <= lista.length && lista[portada - 1]) {
    const [elegida] = lista.splice(portada - 1, 1);
    lista.unshift(elegida);
  }
  return lista.filter(Boolean).slice(0, 5);
}

// Letra de la referencia de WhatsApp. Primero se busca en la pestaña "Cuentas" (columna "Letra");
// si la cuenta no está ahí: "Nissan…" → N · "Chevrolet…" → C · "…Kasa…" → K · vacío → A.
function letraCuenta(v, letras = {}) {
  const t = normalizar(v);
  if (t && letras[t]) return letras[t];
  if (t.includes("kasa")) return "K";
  if (t.includes("nissan")) return "N";
  if (t.includes("chevrolet") || t.includes("chevy")) return "C";
  return t ? t.charAt(0).toUpperCase() : "A";
}

const verdadero = (v) => ["si", "sí", "true", "1", "x", "verdadero"].includes(normalizar(v));

export function partirTitulo(titulo) {
  const palabras = String(titulo).trim().split(/\s+/);
  const primera = palabras[0] || "";
  const marcaCompuesta = ["alfa romeo", "land rover"].includes(normalizar(palabras.slice(0, 2).join(" ")));
  const marca = marcaCompuesta
    ? palabras.slice(0, 2).map((p) => p[0].toUpperCase() + p.slice(1).toLowerCase()).join(" ")
    : MARCAS_ESPECIALES[normalizar(primera)] || primera.charAt(0).toUpperCase() + primera.slice(1).toLowerCase();

  const resto = palabras.slice(marcaCompuesta ? 2 : 1);
  const iAnio = resto.findIndex((p) => /^(19[89]\d|20[0-4]\d)$/.test(p));
  const anio = iAnio === -1 ? null : Number(resto[iAnio]);
  const modelo = (iAnio === -1 ? resto.slice(0, 1) : resto.slice(0, iAnio)).join(" ");
  const version = (iAnio === -1 ? resto.slice(1) : resto.slice(iAnio + 1)).join(" ");
  return { marca, modelo, anio, version };
}

// origen: "agencia" (pestaña de Mercado Libre) o "cliente" (pestaña "Clientes", autos de particulares).
// Lee la pestaña "Cuentas" y regresa { "nissan iztacalco": "N", ... }
export function letrasDeCuentas(filas) {
  if (!filas.length) return {};
  const enc = filas[0];
  const iNombre = buscarColumna(enc, "cuenta");
  const iLetra = buscarColumna(enc, "letra");
  if (iNombre === -1 || iLetra === -1) return {};
  const letras = {};
  filas.slice(1).forEach((f) => {
    const nombre = normalizar(f[iNombre]);
    const letra = String(f[iLetra] ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
    if (nombre && letra) letras[nombre] = letra;
  });
  return letras;
}

function columnasDeAutos(enc) {
  return {
    id: buscarColumna(enc, "id publicacion", "id"),
    titulo: buscarColumna(enc, "titulo"),
    precio: buscarColumna(enc, "precio (mxn)", "precio"),
    km: buscarColumna(enc, "km", "kilometraje"),
    estado: buscarColumna(enc, "estado"),
    visto: buscarColumna(enc, "primera vez visto", "primera vez", "fecha de alta", "fecha"),
    anterior: buscarColumna(enc, "precio anterior"),
    bajo: buscarColumna(enc, "bajo de precio", "bajo precio"),
    pago: buscarColumna(enc, "forma de pago", "pago"),
    cuenta: buscarColumna(enc, "cuenta", "agencia"),
    // Número de foto (1–5) que debe salir primero; sirve cuando la Foto 1 es un acercamiento
    portada: buscarColumna(enc, "foto portada", "portada"),
    // Ficha (opcionales: si no existen o están vacías, se deduce del título)
    motor: buscarColumna(enc, "motor"),
    transmision: buscarColumna(enc, "transmision"),
    pasajeros: buscarColumna(enc, "pasajeros", "numero de pasajeros", "asientos"),
  };
}

function claveDeAuto(titulo, valorKm) {
  const km = /\d/.test(String(valorKm ?? "")) ? numero(valorKm) : null;
  const { marca, modelo, anio } = partirTitulo(titulo);
  if (!marca || !modelo || !anio || km == null) return "";
  const limpiar = (valor) => normalizar(valor).replace(/[^a-z0-9]/g, "");
  return [limpiar(marca), limpiar(modelo), anio, km].join("|");
}

// Alinea las filas de Stellantis con las columnas de Hoja 1 y da prioridad a la publicación visible de la hoja.
export function unirFilasAgencia(agencia, stellantis, cuentaVisible) {
  if (!stellantis.length) return agencia;
  if (!agencia.length) return stellantis;
  const encabezados = [...agencia[0]];
  const columnasHoja = columnasDeAutos(encabezados);
  const columnasFuente = columnasDeAutos(stellantis[0]);
  const enHoja = new Set();
  for (const fila of agencia.slice(1)) {
    if (normalizar(fila[columnasHoja.estado]) !== "activa" || !cuentaVisible(fila[columnasHoja.cuenta])) continue;
    const clave = claveDeAuto(fila[columnasHoja.titulo], fila[columnasHoja.km]);
    if (clave) enHoja.add(clave);
  }

  const posiciones = stellantis[0].map((nombre, i) => {
    const campo = Object.keys(columnasFuente).find((k) => columnasFuente[k] === i);
    const posicion = campo ? columnasHoja[campo] : encabezados.findIndex((h) => normalizar(h) === normalizar(nombre));
    return posicion === -1 ? encabezados.push(nombre) - 1 : posicion;
  });
  const nuevas = stellantis.slice(1)
    .filter((f) => !enHoja.has(claveDeAuto(f[columnasFuente.titulo], f[columnasFuente.km])))
    .map((fila) => {
      const alineada = [];
      posiciones.forEach((columna, i) => { alineada[columna] = fila[i]; });
      return alineada;
    });
  return [encabezados, ...agencia.slice(1), ...nuevas];
}

export function filasAAutos(filas, origen = "agencia", letras = {}) {
  if (!filas.length) return [];
  const esCliente = origen === "cliente";
  const enc = filas[0];
  const col = columnasDeAutos(enc);
  const valor = (f, i) => (i !== -1 ? f[i] : "");
  const colFotos = enc
    .map((h, i) => (/^foto\s*\d+$/.test(normalizar(h)) ? i : -1))
    .filter((i) => i !== -1);

  const autos = [];
  filas.slice(1).forEach((f, fila) => {
    const estado = normalizar(f[col.estado]);
    const titulo = String(f[col.titulo] ?? "").trim();
    if (!titulo) return;
    // Agencia: solo "Activa". Clientes: también se muestra si Estado está vacío
    // (para que Luis solo escriba "Vendida" cuando ya no esté disponible).
    if (!(estado === "activa" || (esCliente && estado === ""))) return;

    const precio = numero(f[col.precio]);
    const anterior = col.anterior !== -1 ? numero(f[col.anterior]) : null;
    const { marca, modelo, anio, version } = partirTitulo(titulo);

    const pagoTexto = col.pago !== -1 ? String(f[col.pago] ?? "").trim() : "";
    const id = esCliente
      ? `P${fila + 2}`
      : String(col.id !== -1 && f[col.id] ? f[col.id] : `A${fila + 2}`);
    autos.push({
      id,
      origen,
      // Referencia discreta para el WhatsApp de Luis: N = Nissan, C = Chevrolet, P = particular.
      // El nombre de la agencia NO se manda al navegador.
      ref: `${esCliente ? "P" : letraCuenta(col.cuenta !== -1 ? f[col.cuenta] : "", letras)}-${id.replace(/^[AP]/, "")}`,
      // Particulares: de contado salvo que la columna "Forma de pago" diga otra cosa.
      pago: pagoTexto || (esCliente ? "Contado" : ""),
      titulo,
      marca,
      modelo,
      tipo: tipoVehiculo(marca, modelo, titulo),
      version,
      anio,
      motor: motorDe(valor(f, col.motor), titulo),
      transmision: transmisionDe(valor(f, col.transmision), titulo),
      pasajeros: pasajerosDe(valor(f, col.pasajeros), titulo),
      financiamiento: financiamientoDe(anio, esCliente),
      estado: "Disponible", // solo llegan aquí los autos activos
      precio,
      km: col.km !== -1 ? numero(f[col.km]) : null,
      visto: col.visto !== -1 ? fecha(f[col.visto]) : "",
      cuenta: esCliente ? "" : String(valor(f, col.cuenta) ?? "").trim(), // interno: no sale al navegador
      fila, // sirve para desempatar: lo agregado más abajo en la hoja es más nuevo
      fotos: ordenarFotos(colFotos.map((i) => urlFoto(f[i])), numero(valor(f, col.portada))),
      bajoPrecio:
        (col.bajo !== -1 && verdadero(f[col.bajo])) ||
        (anterior !== null && precio !== null && precio < anterior),
    });
  });
  return autos;
}
