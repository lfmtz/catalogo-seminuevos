// =========================================================
// Vitrina animada (PROTOTIPO): autos destacados que "se abren".
// Una foto grande de fondo con el auto destacado y una fila de tarjetas con los siguientes.
// Cada cierto tiempo (o al tocar una tarjeta) la tarjeta crece hasta llenar la vitrina
// y pasa a ser el nuevo destacado. Sin librerías: Web Animations API + clip-path.
// Usa la misma configuración y datos que el catálogo (window.CATALOGO).
// =========================================================
"use strict";

(() => {
  const CFG = Object.assign({ asesor: "Luis", whatsapp: "525521787900", datos: "/api/autos" }, window.CATALOGO || {});
  const DURACION = 6500;          // ms que se queda cada auto
  const CUANTOS = 6;              // autos en la vitrina
  const reducir = matchMedia("(prefers-reduced-motion: reduce)");

  const $ = (s, el = document) => el.querySelector(s);
  const fmt = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
  const precioTxt = (n) => (n ? fmt.format(n).replace(/\s?MXN/, "").replace("MX", "") : "Consultar");
  const num = new Intl.NumberFormat("es-MX");
  const wa = (a) => `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(`Hola, me interesa el ${a.titulo}${a.ref ? ` (Ref. ${a.ref})` : ""}`)}`;

  const v = $("#vitrina");
  if (!v) return;
  const fondo = $(".vitrina-fondo", v);
  const texto = $(".vitrina-texto", v);
  const fila = $(".vitrina-tarjetas", v);
  const barra = $(".vitrina-progreso span", v);
  const contador = $(".vitrina-contador", v);

  let autos = [];
  let actual = 0;
  let animando = false;
  let pausada = false;

  // ---------- Datos: los más atractivos con foto, sin repetir modelo ----------
  fetch(CFG.datos, { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((d) => {
      const vistos = new Set();
      autos = (d.autos || [])
        .filter((a) => a.fotos && a.fotos.length)
        .sort((a, b) => (b.bajoPrecio - a.bajoPrecio) || (b.precio || 0) - (a.precio || 0))
        .filter((a) => { const k = `${a.marca} ${a.modelo}`; if (vistos.has(k)) return false; vistos.add(k); return true; })
        .slice(0, CUANTOS);
      if (autos.length < 2) return;
      v.hidden = false;
      document.body.classList.add("con-vitrina");
      fondo.append(capa(autos[0]));
      pintarTexto(autos[0], false);
      pintarTarjetas(false);
      precargar(1);
      arrancar();
    })
    .catch(() => {}); // si algo falla, la página sigue sin vitrina

  // ---------- Piezas ----------
  // Capa de fondo: foto completa sobre la misma foto difuminada (no recorta el auto en celular)
  function capa(a) {
    const c = document.createElement("div");
    c.className = "vitrina-capa";
    c.style.setProperty("--foto", `url("${a.fotos[0]}")`);
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    // En pantalla ancha, si la foto no tiene una forma parecida a la vitrina, se muestra completa
    // (con el fondo difuminado) en lugar de recortar el auto.
    img.onload = () => {
      const r = img.naturalWidth / img.naturalHeight;
      const caja = v.clientWidth / (v.clientHeight || 1);
      if (Math.abs(r - caja) / caja > 0.03) c.classList.add("foto-estrecha");
    };
    img.src = a.fotos[0];
    c.append(img);
    return c;
  }

  function pintarTexto(a, animar = true) {
    texto.innerHTML = `
      <p class="v-eyebrow"></p>
      <h2 class="v-modelo"></h2>
      <p class="v-version"></p>
      <p class="v-datos"></p>
      <div class="v-pie">
        <strong class="v-precio"></strong>
        <a class="btn btn--primario v-wa" target="_blank" rel="noopener">Me interesa</a>
      </div>`;
    $(".v-eyebrow", texto).textContent = [a.marca, a.anio, a.bajoPrecio ? "Bajó de precio" : ""].filter(Boolean).join(" · ");
    $(".v-modelo", texto).textContent = a.modelo || a.titulo;
    $(".v-version", texto).textContent = a.version || "";
    $(".v-datos", texto).textContent = [a.km != null ? `${num.format(a.km)} km` : "", a.transmision, a.motor].filter(Boolean).join("  ·  ");
    $(".v-precio", texto).textContent = precioTxt(a.precio);
    $(".v-wa", texto).href = wa(a);
    contador.textContent = `${String(actual + 1).padStart(2, "0")} / ${String(autos.length).padStart(2, "0")}`;
    if (animar && !reducir.matches) {
      [...texto.children].forEach((el, k) =>
        el.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }],
          { duration: 600, delay: 60 * k, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "both" }));
    }
  }

  // Tarjetas: los siguientes autos en orden
  function pintarTarjetas(animar = true) {
    fila.innerHTML = "";
    for (let k = 1; k < autos.length; k++) {
      const n = (actual + k) % autos.length;
      const a = autos[n];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "v-tarjeta";
      b.dataset.n = n;
      b.setAttribute("aria-label", `Ver ${a.marca} ${a.modelo} ${a.anio || ""}`);
      const img = new Image();
      img.alt = "";
      img.loading = k <= 3 ? "eager" : "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      // Miniatura sin recorte: si la foto no tiene la forma de la tarjeta, va completa
      // sobre la misma foto difuminada.
      b.style.setProperty("--foto", `url("${a.fotos[0]}")`);
      img.onload = () => {
        const r = img.naturalWidth / img.naturalHeight;
        const caja = b.clientWidth / (b.clientHeight || 1);
        if (Math.abs(r - caja) / caja > 0.02) b.classList.add("v-tarjeta--ajustada");
      };
      img.src = a.fotos[0];
      const t = document.createElement("span");
      t.className = "v-tarjeta-txt";
      t.textContent = `${a.modelo} · ${a.anio || ""}`;
      b.append(img, t);
      b.addEventListener("click", () => ir(n, b));
      fila.append(b);
      if (animar && !reducir.matches) {
        b.animate([{ opacity: 0, transform: "translateX(24px)" }, { opacity: 1, transform: "none" }],
          { duration: 500, delay: 80 + 60 * k, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "both" });
      }
    }
  }

  function precargar(n) {
    const a = autos[n % autos.length];
    if (a) { const i = new Image(); i.referrerPolicy = "no-referrer"; i.src = a.fotos[0]; }
  }

  // ---------- Cambio de auto: la tarjeta "se abre" ----------
  async function ir(n, desde) {
    if (animando || n === actual) return;
    animando = true;
    detener();
    const a = autos[n];
    const nueva = capa(a);

    if (desde && !reducir.matches) {
      // La nueva capa cubre toda la vitrina, pero se recorta al tamaño de la tarjeta y se "abre"
      const r = desde.getBoundingClientRect();
      const c = v.getBoundingClientRect();
      const ins = `inset(${r.top - c.top}px ${c.right - r.right}px ${c.bottom - r.bottom}px ${r.left - c.left}px round 10px)`;
      nueva.classList.add("vitrina-capa--abriendo");
      fondo.append(nueva);
      desde.style.visibility = "hidden";
      texto.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-12px)" }], { duration: 260, fill: "forwards", easing: "ease-in" });
      await nueva.animate([{ clipPath: ins }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }],
        { duration: 950, easing: "cubic-bezier(0.77, 0, 0.18, 1)" }).finished.catch(() => {});
    } else {
      // Sin animación de apertura (o con "reducir movimiento"): fundido suave
      nueva.style.opacity = "0";
      fondo.append(nueva);
      await nueva.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reducir.matches ? 200 : 500, fill: "forwards" }).finished.catch(() => {});
      nueva.style.opacity = "";
    }
    nueva.classList.remove("vitrina-capa--abriendo");
    while (fondo.children.length > 1) fondo.firstElementChild.remove();
    actual = n;
    pintarTexto(a);
    pintarTarjetas();
    precargar(n + 1);
    animando = false;
    arrancar();
  }

  const siguiente = () => ir((actual + 1) % autos.length, fila.firstElementChild);
  const anterior = () => ir((actual - 1 + autos.length) % autos.length, null);

  // ---------- Tiempo y barra de progreso ----------
  let anim = null;
  function arrancar() {
    if (!barra) return;
    anim?.cancel();
    anim = barra.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: DURACION, easing: "linear", fill: "forwards" });
    anim.onfinish = () => { if (!pausada) siguiente(); };
    if (pausada) anim.pause();
  }
  function detener() { anim?.cancel(); anim = null; }
  function pausar(si) {
    pausada = si;
    v.classList.toggle("vitrina--pausada", si);
    if (!anim) return;
    si ? anim.pause() : anim.play();
  }

  // Se pausa mientras el cliente la toca o pasa el mouse, y cuando la pestaña no se ve
  v.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") pausar(true); });
  v.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") pausar(false); });
  document.addEventListener("visibilitychange", () => pausar(document.hidden));

  // Deslizar con el dedo sobre la foto: izquierda = siguiente, derecha = anterior
  let x0 = null, y0 = null, t0 = 0;
  fondo.parentElement.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); pausar(true); }, { passive: true });
  fondo.parentElement.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && Date.now() - t0 < 800 && !e.target.closest(".vitrina-tarjetas")) {
      dx < 0 ? siguiente() : anterior();
    }
    setTimeout(() => pausar(false), 2500);
  }, { passive: true });

  // Teclado: flechas cuando la vitrina tiene el foco
  v.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); siguiente(); }
    if (e.key === "ArrowLeft") { e.preventDefault(); anterior(); }
  });
})();
