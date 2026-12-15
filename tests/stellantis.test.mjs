import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { analizarListado, analizarFicha, descargarStellantis } from "../netlify/lib/fuente-stellantis.mjs";
import { crearCopiaStellantis, normalizarMotoresStellantis } from "../netlify/lib/inventario-stellantis.mjs";
import { filasAAutos, letrasDeCuentas, unirFilasAgencia } from "../netlify/lib/autos.mjs";

const fixture = (nombre) => readFile(new URL("./fixtures/" + nombre + ".html", import.meta.url), "utf8");
const [listado, ficha] = await Promise.all([fixture("stellantis-listado"), fixture("stellantis-ficha")]);
const [ram] = analizarListado(listado);
const detalle = analizarFicha(ficha);
const fecha = new Date("2026-12-15T13:00:00Z");

test("lee la tarjeta y la ficha y produce un auto con el formato del catálogo", () => {
  assert.equal(ram.id, "15062");
  assert.equal(ram.precio, 650000);
  assert.equal(ram.km, 11752);
  assert.equal(ram.transmision, "Automática");
  assert.equal(ram.carroceria, "Pick Up");
  assert.equal(ram.enlace, "https://stellazaragoza.com.mx/seminuevos/15062/ram-ram-1500/2024/");
  assert.equal(ram.fotos.length, 5);
  assert.equal(new Set(ram.fotos).size, 5);
  assert.match(ram.fotos[0], /^https:\/\/s3\.amazonaws\.com\/stg01maxiaublica\/uploads\/.+ram_ram-1500/);
  assert.deepEqual(detalle, { version: "4p tradesman crew cab v6/3.6 aut 4x4", motor: "3.6 L 6 cilindros", puertas: 4 });

  const { filas } = crearCopiaStellantis([{ ...ram, ...detalle }], null, fecha);
  const letras = letrasDeCuentas([["Cuenta", "Letra"], ["Stellantis Zaragoza", "S"]]);
  const [auto] = filasAAutos(filas, "agencia", letras);
  assert.equal(auto.id, "SZ15062");
  assert.equal(auto.ref, "S-SZ15062");
  assert.equal(auto.titulo, "RAM 1500 2024 4p Tradesman Crew Cab V6/3.6 Aut 4x4");
  assert.equal(auto.version, "4p Tradesman Crew Cab V6/3.6 Aut 4x4");
  assert.equal(auto.motor, "3.6 L 6 cilindros");
  assert.equal(auto.pasajeros, null);
  assert.deepEqual(auto.fotos, ram.fotos);
});

test("rechaza listados inválidos y conserva el listado cuando la ficha falla", async () => {
  const responder = (htmlListado) => async (url) => new Response(
    new URL(url).pathname === "/seminuevos/" ? htmlListado : "",
    { status: new URL(url).pathname === "/seminuevos/" ? 200 : 503 },
  );
  await assert.rejects(descargarStellantis({ fetcher: responder("") }), /Listado inválido/);
  const sinDatos = listado.replaceAll(/<img [^>]+>/g, "").replace("$650,000", "");
  await assert.rejects(descargarStellantis({ fetcher: responder(sinDatos) }), /Listado inválido/);
  assert.deepEqual(await descargarStellantis({ fetcher: responder(listado) }), [ram]);
});

test("mantiene fechas y rebajas por ID y retira autos ausentes", () => {
  const original = crearCopiaStellantis([{ ...ram, ...detalle }, { ...ram, id: "2" }], null, fecha);
  const siguiente = crearCopiaStellantis([{ ...ram, precio: 600000 }], original, new Date("2026-12-16T13:00:00Z"));
  const repetida = crearCopiaStellantis([{ ...ram, precio: 600000 }], siguiente, new Date("2026-12-17T13:00:00Z"));
  const [auto] = filasAAutos(repetida.filas);
  assert.equal(repetida.filas.length, 2);
  assert.equal(repetida.historial.SZ2.primeraVezVisto, "2026-12-15");
  assert.equal(repetida.historial.SZ15062.precioAnterior, 650000);
  assert.equal(auto.visto, "2026-12-15");
  assert.equal(auto.bajoPrecio, true);
  assert.equal(auto.motor, detalle.motor);
});

test("alinea encabezados y evita duplicar una publicación visible de la hoja", () => {
  const { filas } = crearCopiaStellantis([{ ...ram, ...detalle }], null, fecha);
  const hoja = [
    ["Título", "Kilometraje", "ID publicación", "Cuenta", "Estado", "Precio", "Foto 1", "Foto portada"],
    ["Ram 1500 2024 Otra versión", "11,752 km", "ML1", "Agencia de ejemplo", "Activa", 640000, ram.fotos[0], 1],
  ];
  const visible = filasAAutos(unirFilasAgencia(hoja, filas, () => true));
  assert.deepEqual(visible.map((a) => a.id), ["ML1"]);
  const conOculto = filasAAutos(unirFilasAgencia(hoja, filas, () => false));
  assert.deepEqual(conOculto.map((a) => a.id), ["ML1", "SZ15062"]);
  assert.equal(conOculto[1].precio, 650000);
  assert.equal(conOculto[1].km, 11752);
  assert.deepEqual(conOculto[1].fotos, ram.fotos);
});


test("corrige la ruta de Peugeot y admite la galería de la agencia solo para el ID de la tarjeta", () => {
  const galeria = "https://spdfc.s3.us-west-2.amazonaws.com/distribuidores/Stellantis_Zaragoza/seminuevos/";
  const tarjeta = listado.replace("ram-ram-1500/2024/", "peugeot-2008-./2026/")
    .replace(/src="[^"]+"/g, 'src="' + galeria + '15063/1.png"')
    .replace(galeria + '15063/1.png', galeria + '15062/2.png');
  const [auto] = analizarListado(tarjeta);
  assert.equal(auto.enlace, "https://stellazaragoza.com.mx/seminuevos/15062/peugeot-2008/2026/");
  assert.deepEqual(auto.fotos, [galeria + "15062/2.png"]);
});

test("limita las fichas en paralelo y devuelve las tarjetas al agotarse el tiempo", async () => {
  const limite = new AbortController();
  const tarjetas = [15062, 15063, 15064, 15065].map((id) => listado.replace("/15062/", "/" + id + "/")).join("");
  let abiertas = 0;
  const autos = await descargarStellantis({
    signal: limite.signal,
    fetcher: async (url, opciones) => {
      if (new URL(url).pathname === "/seminuevos/") return new Response(tarjetas);
      abiertas++;
      if (abiertas === 3) limite.abort();
      opciones.signal.throwIfAborted();
      await new Promise((_, rechazar) => opciones.signal.addEventListener("abort", () => rechazar(opciones.signal.reason), { once: true }));
    },
  });
  assert.equal(abiertas, 3);
  assert.equal(autos.length, 4);
  assert.ok(autos.every((auto) => auto.precio === 650000 && auto.fotos.length === 5));
});

test("muestra solo la cilindrada si la copia de Stellantis indica cero cilindros", () => {
  const motores = ["1.6 L 0 cilindros", "Turbo 2,0 litros 0 CILINDROS", "3.6 L 6 cilindros", "8.0 L 10 cilindros", "0 cilindros"];
  const copia = crearCopiaStellantis(motores.map((motor, i) => ({ ...ram, id: String(i + 1), motor })), null, fecha);
  const autos = filasAAutos(normalizarMotoresStellantis(copia.filas));
  assert.deepEqual(autos.map((auto) => auto.motor), ["1.6 L", "2,0 L", "3.6 L 6 cilindros", "8.0 L 10 cilindros", ""]);
  assert.deepEqual(filasAAutos(copia.filas).map((auto) => auto.motor), motores);
});
