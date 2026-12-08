"use strict";
const $ = (s) => document.querySelector(s);
const MAX_FOTOS = 5;
let fotos = []; // { data: "data:image/jpeg;base64,…", url: "" }

const aviso = (texto, error = false) => {
  $("#aviso").textContent = texto;
  $("#aviso").classList.toggle("error", error);
};

async function api(cuerpo) {
  const r = await fetch("/api/admin/autos", {
    method: cuerpo ? "POST" : "GET",
    credentials: "same-origin",
    headers: cuerpo ? { "Content-Type": "application/json" } : {},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, ...d };
}

// Reduce la foto en el teléfono antes de subirla. Al volver a generarla se
// eliminan también los datos ocultos de la cámara (como la ubicación).
function reducir(archivo) {
  return new Promise((listo, falla) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.round(img.naturalWidth * escala);
      lienzo.height = Math.round(img.naturalHeight * escala);
      lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
      URL.revokeObjectURL(url);
      listo(lienzo.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); falla(new Error("foto")); };
    // La CSP no permite imágenes "blob:", así que se lee como "data:".
    const lector = new FileReader();
    lector.onload = () => (img.src = lector.result);
    lector.onerror = () => falla(new Error("foto"));
    lector.readAsDataURL(archivo);
  });
}

const boton = (texto, accion) => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = texto;
  b.addEventListener("click", accion);
  return b;
};

function pintarFotos() {
  $("#fotos").replaceChildren(
    ...fotos.map((f, i) => {
      const li = document.createElement("li");
      const img = document.createElement("img");
      img.src = f.data;
      img.alt = `Foto ${i + 1}`;
      li.append(img);
      if (i === 0) {
        const marca = document.createElement("small");
        marca.textContent = "Portada";
        li.append(marca);
      } else {
        li.append(boton("Portada", () => { fotos.unshift(...fotos.splice(i, 1)); pintarFotos(); }));
      }
      li.append(boton("Quitar", () => { fotos.splice(i, 1); pintarFotos(); }));
      return li;
    })
  );
}

async function agregarFotos(ev) {
  const archivos = [...ev.target.files];
  ev.target.value = "";
  for (const archivo of archivos) {
    if (fotos.length >= MAX_FOTOS) return aviso(`Máximo ${MAX_FOTOS} fotos.`, true);
    try {
      fotos.push({ data: await reducir(archivo), url: "" });
      pintarFotos();
      aviso("");
    } catch {
      aviso("Una foto no se pudo leer. Intenta con otra.", true);
    }
  }
}

const precio = (n) => (n ? "$" + n.toLocaleString("es-MX") : "");

async function cargarLista() {
  const d = await api().catch(() => null);
  if (!d) return aviso("Sin conexión. Recarga la página.", true);
  if (d.status === 401) return location.assign("/admin/");
  if (!d.ok) return aviso(d.error || "No se pudo cargar.", true);
  if ($("#aviso").textContent === "Cargando…") aviso("");
  $("#oculto").hidden = d.visibles;
  $("#lista").replaceChildren(
    ...d.autos.map((a) => {
      const li = document.createElement("li");
      li.className = "auto";
      const texto = document.createElement("span");
      const titulo = document.createElement("strong");
      const detalle = document.createElement("small");
      titulo.textContent = a.titulo;
      detalle.textContent = [precio(a.precio), a.estado === "Activa" ? "En el catálogo" : a.estado].filter(Boolean).join(" · ");
      texto.append(titulo, detalle);
      const activa = a.estado === "Activa";
      li.append(
        texto,
        boton(activa ? "Vendido" : "Reactivar", async (ev) => {
          if (activa && !confirm(`¿Marcar como vendido ${a.titulo}?`)) return;
          ev.target.disabled = true;
          const r = await api({ accion: "estado", fila: a.fila, titulo: a.titulo, estado: activa ? "Vendida" : "Activa" }).catch(() => null);
          aviso(r?.ok ? "Listo. Se actualiza en el catálogo en un momento." : r?.error || "Sin conexión.", !r?.ok);
          cargarLista();
        })
      );
      return li;
    })
  );
  if (!d.autos.length) {
    const li = document.createElement("li");
    li.textContent = "Todavía no has subido autos.";
    $("#lista").append(li);
  }
}

$("#camara").addEventListener("change", agregarFotos);
$("#galeria").addEventListener("change", agregarFotos);

$("#alta").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (!fotos.length) return aviso("Agrega al menos una foto.", true);
  const auto = Object.fromEntries(new FormData(ev.target));
  const publicar = $("#publicar");
  publicar.disabled = true;
  try {
    for (const [i, f] of fotos.entries()) {
      if (f.url) continue; // ya subida en un intento anterior
      aviso(`Subiendo foto ${i + 1} de ${fotos.length}…`);
      const r = await api({ accion: "foto", datos: f.data.split(",")[1] });
      if (!r.ok) throw r;
      f.url = r.url;
    }
    aviso("Guardando datos…");
    const r = await api({ accion: "alta", auto, fotos: fotos.map((f) => f.url) });
    if (!r.ok) throw r;
    ev.target.reset();
    fotos = [];
    pintarFotos();
    aviso(`Publicado: ${r.titulo}. ${r.alInstante ? "Se ve en el catálogo en un minuto aproximadamente." : "Puede tardar unos minutos en verse."}`);
    cargarLista();
  } catch (e) {
    aviso(e?.error || "Sin conexión. Tus datos siguen aquí: intenta de nuevo.", true);
  } finally {
    publicar.disabled = false;
  }
});

cargarLista();
