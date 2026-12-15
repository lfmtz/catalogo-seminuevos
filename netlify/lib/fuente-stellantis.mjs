import { load } from "cheerio";
import { partirTitulo } from "./autos.mjs";
import { normalizar } from "./visibles.mjs";

const LISTADO = new URL("https://stellazaragoza.com.mx/seminuevos/");
export const CUENTA_STELLANTIS = "Stellantis Zaragoza";
export const ENCABEZADOS_STELLANTIS = [
  "ID publicación", "Título", "Precio (MXN)", "Km", "Estado", "Primera vez visto",
  "Foto 1", "Foto 2", "Foto 3", "Foto 4", "Foto 5", "Cuenta", "Precio anterior",
  "Motor", "Transmisión", "Pasajeros",
];

const texto = (valor) => valor.replace(/\s+/g, " ").trim();

function entero(valor) {
  const cifra = valor.match(/\d[\d,. ]*/)?.[0].trim();
  return cifra ? Number(cifra.replace(/[, ]/g, "")) : null;
}

export function analizarListado(html) {
  const $ = load(html);
  const autos = new Map();
  for (const tarjeta of $("article.seminuevos").toArray()) {
    const ficha = $(tarjeta);
    const enlace = ficha.find("a.btn-ver-detalle").attr("href") || "";
    const ruta = enlace.match(/^\/seminuevos\/(\d+)\/([\w%.-]+)\/(\d{4})\/(?:[?#].*)?$/);
    if (!ruta) continue;
    const [, id, modeloUrl, anio] = ruta;
    // La agencia agrega "-." a algunos Peugeot, pero su ficha responde sin ese sufijo.
    const modeloCanonico = modeloUrl.replace(/-\.+$/, "");
    if (/^\.*$/.test(modeloCanonico)) continue;
    const encabezado = ficha.find(".info-general h3").clone();
    encabezado.find("strong").remove();
    const marcaModelo = texto(encabezado.text());
    if (!marcaModelo) continue;
    const [km, transmision, carroceria] = ficha.find(".info-detalles .col-4")
      .toArray().map((nodo) => texto($(nodo).text()));
    const fotos = new Set();
    for (const foto of ficha.find(".foto img").toArray()) {
      const url = $(foto).attr("src") || "";
      const maxipublica = /^https:\/\/s3\.amazonaws\.com\/stg01maxiaublica\/uploads\/[^?#\s]+\.(?:jpe?g|png|webp|avif)$/i;
      const agencia = "https://spdfc.s3.us-west-2.amazonaws.com/distribuidores/Stellantis_Zaragoza/seminuevos/" + id + "/";
      if (maxipublica.test(url) || (url.startsWith(agencia) && /^\d+\.(?:jpe?g|png|webp|avif)$/i.test(url.slice(agencia.length)))) {
        fotos.add(url);
      }
      if (fotos.size === 5) break;
    }
    autos.set(id, {
      id, marcaModelo, anio: Number(anio), precio: entero(ficha.find(".precio").first().text()),
      km: entero(km || ""), transmision: transmision || "", carroceria: carroceria || "",
      fotos: [...fotos], enlace: new URL([id, modeloCanonico, anio, ""].join("/"), LISTADO).href,
    });
  }
  return [...autos.values()];
}

export function analizarFicha(html) {
  const $ = load(html);
  const campos = new Map();
  for (const caracteristica of $(".textCaracteristicas").toArray()) {
    const [etiqueta, valor] = $(caracteristica).children("span").toArray();
    if (etiqueta && valor) campos.set(normalizar($(etiqueta).text()), texto($(valor).text()));
  }
  return {
    version: campos.get("version") || "",
    motor: campos.get("motor") || "",
    puertas: entero(campos.get("numero de puertas") || ""),
  };
}

function tituloDe({ marcaModelo, anio, version }) {
  const palabras = marcaModelo.replace(/\s+(?:VUD(?:\s+4x4)?|\.)$/i, "").split(" ");
  if (palabras.length > 2 && normalizar(palabras[0]) === normalizar(palabras[1])) palabras.splice(1, 1);
  const { marca } = partirTitulo(palabras[0]);
  palabras[0] = /^[A-Z]{2,4}$/.test(palabras[0]) ? palabras[0] : marca;
  const versionFormateada = (version || "").replace(/[\p{L}\d]+/gu, (palabra) => {
    if (/^(v\d|cvt|dsg|awd|fwd|rwd|tsi|tdi|phev|hev|suv|gt|srt|rs|rt|sx|lx|xl|lt|ltz|at|mt)$/i.test(palabra)) {
      return palabra.toUpperCase();
    }
    if (/^(de|en|con|y|\d+p|\dx\d)$/i.test(palabra)) return palabra.toLowerCase();
    return palabra[0].toUpperCase() + palabra.slice(1);
  });
  return [...palabras, anio, versionFormateada].filter(Boolean).join(" ");
}

export function filaStellantis(auto, primeraVezVisto, precioAnterior) {
  const fotos = Array.from({ length: 5 }, (_, i) => auto.fotos[i] || "");
  return [
    "SZ" + auto.id, tituloDe(auto), auto.precio, auto.km, "Activa", primeraVezVisto,
    ...fotos, CUENTA_STELLANTIS, precioAnterior, auto.motor || "", auto.transmision, "",
  ];
}

export async function descargarStellantis({ signal = AbortSignal.timeout(17_000), fetcher = fetch } = {}) {
  async function descargar(url) {
    const respuesta = await fetcher(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(4_000)]),
      headers: { "User-Agent": "Mozilla/5.0" },
      redirect: "error",
    });
    if (!respuesta.ok) throw new Error("La agencia respondió HTTP " + respuesta.status);
    return respuesta.text();
  }

  const autos = analizarListado(await descargar(LISTADO));
  const incompletos = autos.filter((auto) => !(auto.precio > 0) || !auto.fotos.length).length;
  if (!autos.length || incompletos > autos.length / 2) {
    throw new Error("Listado inválido de Stellantis (" + autos.length + " autos, " + incompletos + " sin precio o fotos)");
  }

  const pendientes = autos.values();
  async function completarFichas() {
    for (const auto of pendientes) {
      if (signal.aborted) break;
      try {
        Object.assign(auto, analizarFicha(await descargar(auto.enlace)));
      } catch (error) {
        if (!signal.aborted) console.warn("Ficha de Stellantis no disponible, ID " + auto.id + ":", error.message);
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, completarFichas));
  return autos;
}
