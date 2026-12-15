"use strict";
const $ = (s) => document.querySelector(s);
let guardadas = [];

const aviso = (texto, error = false) => {
  $("#aviso").textContent = texto;
  $("#aviso").classList.toggle("error", error);
};

async function api(cuerpo) {
  const r = await fetch("/api/admin", {
    method: cuerpo ? "POST" : "GET",
    credentials: "same-origin",
    headers: cuerpo ? { "Content-Type": "application/json" } : {},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, ...d };
}

function mostrarEntrada(mensaje = "") {
  $("#panel").hidden = true;
  $("#entrar").hidden = false;
  aviso(mensaje, Boolean(mensaje));
  $("#clave").focus();
}

const interruptores = () => [...document.querySelectorAll("#lista input")];

function revisar() {
  const hayCambios = interruptores().some((i, n) => i.checked !== guardadas[n].visible);
  const total = interruptores().reduce((s, i, n) => s + (i.checked ? guardadas[n].autos : 0), 0);
  $("#total").textContent = `El catálogo mostrará ${total} autos.`;
  $("#guardar").disabled = !hayCambios;
}

function pintar(cuentas) {
  guardadas = cuentas;
  $("#lista").replaceChildren(
    ...cuentas.map((c) => {
      const li = document.createElement("li");
      const etiqueta = document.createElement("label");
      const texto = document.createElement("span");
      const nombre = document.createElement("strong");
      const autos = document.createElement("small");
      const input = document.createElement("input");
      nombre.textContent = c.nombre;
      autos.textContent = c.autos === 1 ? "1 auto" : `${c.autos} autos`;
      input.type = "checkbox";
      input.setAttribute("role", "switch");
      input.checked = c.visible;
      input.addEventListener("change", () => { aviso(""); revisar(); });
      texto.append(nombre, autos);
      etiqueta.append(texto, input);
      li.append(etiqueta);
      return li;
    })
  );
  $("#entrar").hidden = true;
  $("#panel").hidden = false;
  revisar();
}

async function cargar() {
  const d = await api().catch(() => null);
  if (!d) return aviso("Sin conexión. Recarga la página.", true);
  if (d.status === 401) return mostrarEntrada();
  if (!d.ok) return aviso(d.error || "No se pudo cargar.", true);
  aviso("");
  pintar(d.cuentas);
}

$("#entrar").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  aviso("Revisando…");
  const d = await api({ accion: "entrar", clave: $("#clave").value }).catch(() => null);
  if (!d || !d.ok) return aviso(d?.error || "Sin conexión.", true);
  $("#clave").value = "";
  cargar();
});

$("#panel").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  $("#guardar").disabled = true;
  aviso("Guardando…");
  const cambios = Object.fromEntries(interruptores().map((i, n) => [guardadas[n].nombre, i.checked]));
  const d = await api({ accion: "guardar", cambios }).catch(() => null);
  if (d?.status === 401) return mostrarEntrada(d.error);
  if (!d || !d.ok) {
    revisar();
    return aviso(d?.error || "Sin conexión. No se guardó.", true);
  }
  pintar(d.cuentas);
  aviso(d.alInstante ? "Guardado. Se ve en el catálogo en un minuto aproximadamente." : "Guardado. Puede tardar unos minutos en verse.");
});

$("#actualizar-stellantis").addEventListener("click", async (ev) => {
  const boton = ev.currentTarget;
  boton.disabled = true;
  aviso("Actualizando inventario de Stellantis…");
  try {
    const d = await api({ accion: "actualizar-stellantis" });
    if (d.status === 401) return mostrarEntrada(d.error);
    if (!d.ok) return aviso(d.error || "No se pudo actualizar Stellantis.", true);
    const resumen = await api().catch(() => null);
    if (resumen?.ok && $("#guardar").disabled && !$("#panel").hidden) pintar(resumen.cuentas);
    const inventario = d.autos === 1 ? "1 auto" : `${d.autos} autos`;
    aviso(d.alInstante
      ? `Stellantis actualizado. Se guardaron ${inventario}.`
      : `Stellantis actualizado. Se guardaron ${inventario} y el catálogo puede tardar unos minutos en reflejarlo.`);
  } catch {
    aviso("Sin conexión. No se pudo confirmar la actualización.", true);
  } finally {
    boton.disabled = false;
  }
});

$("#salir").addEventListener("click", async () => {
  await api({ accion: "salir" }).catch(() => {});
  mostrarEntrada();
});

cargar();
