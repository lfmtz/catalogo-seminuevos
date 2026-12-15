# Bitácora de cambios

Cada sesión de trabajo (de cualquier IA o persona) agrega **una entrada nueva arriba**, en el mismo commit que
sus cambios. Así quien siga sabe qué páginas y elementos se tocaron. Ver reglas en `AGENTS.md`.

## Plantilla (copiar arriba de la entrada más reciente)

```
### AAAA-MM-DD · <Herramienta: Codex / Antigravity / Claude> · rama <nombre-de-rama>
**Pedido de Luis:** <qué pidió, en una línea>
**Páginas:** </, /demo-noir/, /admin/autos/…>
**Elementos:** <ej. tarjeta de auto › franja de financiamiento; vitrina › miniaturas>
**Archivos y funciones:** <ej. public/app.js › crearTarjeta(); public/styles.css › .financiamiento>
**Qué cambió:** <descripción corta>
**Cómo se probó:** <celular/computadora, datos usados, consola sin errores…>
**Pendiente / sin probar:** <lo que falta o no se pudo verificar>
**Commit(s):** <hash corto>
```

---

### 2026-12-15 · Codex · rama codex/cilindrada-stellantis
**Pedido de Luis:** Mostrar solo la cilindrada cuando Stellantis Zaragoza devuelve cero cilindros, como en el Volkswagen T-Cross.
**Páginas:** `/`, incluida la respuesta de `/api/autos`.
**Elementos:** Tarjeta de auto › motor en la ficha.
**Archivos y funciones:** `netlify/lib/inventario-stellantis.mjs` › `normalizarMotoresStellantis()` y `leerFilasStellantis()`. `tests/stellantis.test.mjs` › prueba de cilindrada.
**Qué cambió:** Al leer la copia de Stellantis se muestra solo la cilindrada si el campo de motor declara cero cilindros. Funciona también con los autos que ya estaban guardados en Blobs. El inventario de la hoja conserva su tratamiento habitual.
**Cómo se probó:** `node --test` con una copia de Blobs en memoria. Se verificó el caso del T-Cross, la separación del dato incorrecto con distintos formatos y motores con un número válido de cilindros.
**Pendiente / sin probar:** Comprobar el T-Cross en el catálogo publicado tras el despliegue.
**Commit(s):** (este commit)

### 2026-12-15 · Codex · rama codex/inventario-stellantis
**Pedido de Luis:** Cargar el inventario de Stellantis Zaragoza todos los días y permitir una actualización manual desde el panel.
**Páginas:** `/` y `/admin/`.
**Elementos:** Tarjetas de agencia, fotos, ficha, financiamiento, referencia de WhatsApp, interruptor por cuenta y botón «Actualizar Stellantis ahora».
**Archivos y funciones:** `netlify/lib/fuente-stellantis.mjs` › `analizarListado()`, `analizarFicha()`, `descargarStellantis()`, `filaStellantis()`. `netlify/lib/inventario-stellantis.mjs` › `crearCopiaStellantis()`, `actualizarStellantis()`, `leerFilasStellantis()`. `netlify/functions/actualizar-stellantis.mjs` › tarea diaria. `netlify/functions/admin.mjs` › `resumen()` y POST con acción `actualizar-stellantis`. `netlify/functions/autos.mjs` y `netlify/lib/autos.mjs` › `unirFilasAgencia()`, `partirTitulo()`. `public/admin/index.html`, `admin.js` y `admin.css` › `#actualizar-stellantis`. Dependencias en `package.json` y `package-lock.json`, ejemplos y pruebas en `tests/`, guía en `DESPLIEGUE.md`.
**Qué cambió:** Netlify lee la agencia a las 7:00 a. m. de CDMX y guarda una copia con historial por ID en Blobs. El catálogo reutiliza el formato de `Hoja 1` y el panel ofrece una actualización manual sin escribir el inventario en Google Sheets. El lector corrige el sufijo erróneo de cuatro enlaces de Peugeot y acepta la galería S3 alterna de la agencia cuando la ruta incluye el ID exacto del auto.
**Cómo se probó:** Seis pruebas con `node --test`. La página real entregó 25 autos, todos con fotos, motor y versión. Netlify Dev con Blobs local y Sheets simulado devolvió 401 sin sesión y guardó 25 autos con sesión en cerca de 2 s usando el HTML capturado. También se invocó la función programada en local y se comprobó que apagar la cuenta oculta los 25 autos. La API devolvió cinco fotos, motor, financiamiento y la referencia `S-SZ15062` para la RAM.
**Pendiente / sin probar:** La revisión visual a 390 px y en computadora quedó pendiente por el arranque de los navegadores automatizados y el acceso del navegador integrado al servidor local. Falta comprobar la programación y la purga de CDN en el despliegue publicado con el Sheet real.
**Commit(s):** (este commit)

### 2026-12-15 · Claude · rama claude/busy-cannon-8a1mgt (solo evaluación, sin código)
**Pedido de Luis:** Tomar el inventario de la página de su agencia: https://stellazaragoza.com.mx/seminuevos/
**Páginas:** ninguna del catálogo (evaluación).
**Hallazgos:**
- **No hay feed ni API pública**: no es WordPress (`/wp-json/` 404), sin `/feed/`; el `sitemap.xml` solo lista la portada de seminuevos.
- La página se arma **en el servidor**: el HTML ya trae los autos (24 al 15-dic, todos en una sola página, sin paginación).
- `robots.txt` solo bloquea `/info/`; la sección de seminuevos está permitida.
- Inventario y fotos vienen de la plataforma **Maxipública** (fotos en `https://s3.amazonaws.com/stg01maxiaublica/uploads/...`, públicas).
- **Tarjeta del listado**: marca y modelo ("Ram Ram 1500"), año, precio ("$650,000"), km ("11,752 kms"), transmisión, carrocería
  ("Pick Up"), distribuidor ("Stellantis Zaragoza"), varias fotos y enlace de detalle
  `/seminuevos/<id>/<marca-modelo>/<año>/`.
- **Ficha de detalle**: versión ("4p tradesman crew cab v6/3.6 aut 4x4"), motor ("3.6 L 6 cilindros"), transmisión, km, carrocería,
  número de puertas, colores, estado/ciudad (Iztacalco) y fecha de alta. **No muestra número de serie (VIN).** No trae pasajeros.
**Opciones:** (1) que la tarea diaria de Chrome lea la página y escriba en `Hoja 1` con `Cuenta` = "Stellantis Zaragoza" (sin cambiar
código); (2) una función de Netlify que lea el HTML desde el servidor (automático, pero se rompe si la agencia cambia su página);
(3) pedir a la agencia o a Maxipública un feed/exportación del inventario (lo más estable).
**Pendiente:** que Luis elija la opción.
**Decisión de Luis (15-dic):** no pedir feed a la agencia; **lector automático diario** (opción 2), lo programa Codex en la rama
`codex/inventario-stellantis`. Claude agregó en la hoja, pestaña `Cuentas`, la fila **"Stellantis Zaragoza"**, letra **S**, `Mostrar` = Sí.
**Commit(s):** d7fefe5 y el siguiente

### 2026-12-15 · Claude · rama claude/busy-cannon-8a1mgt
**Pedido de Luis:** Preparar una guía para que Codex y Antigravity puedan trabajar el proyecto y dejen rastro de cada cambio.
**Páginas:** ninguna (solo documentación).
**Elementos:** —
**Archivos y funciones:** `AGENTS.md` (nuevo), `BITACORA.md` (nuevo), `CLAUDE.md` (nuevo).
**Qué cambió:** guía para asistentes de IA, esta bitácora y aviso a Claude para leer ambas al iniciar.
También se trajo a esta copia el panel `/admin` y `/admin/autos/` que otra sesión ya había juntado en la rama (PR #1).
**Cómo se probó:** revisión de archivos; no cambia código.
**Pendiente / sin probar:** ver "Pendientes conocidos" en `AGENTS.md`.
**Commit(s):** (este commit)

### Resumen de lo hecho antes de la bitácora (nov–dic 2026, Claude)
- **Catálogo principal** (`/`): lee el Sheet desde el servidor (`/api/autos`), acceso libre (código opcional con `PEDIR_CODIGO`), tema oscuro con dorado.
- **Tarjeta de auto** (`public/app.js › crearTarjeta()`): carrusel con deslizamiento, ficha (año, km, transmisión, motor, pasajeros, estado), franja de financiamiento, botón WhatsApp con `Ref. X-ID`.
- **Filtros**: texto, marca, tipo de vehículo (`netlify/lib/tipos.mjs`), precio; pestañas Todos / Agencia / Particulares; orden; "Ver más" de 20 en 20.
- **Filas destacadas** (`pintarDestacados()`): Bajaron de precio, Recién llegados, Menos de $250,000.
- **Fotos completas** (`ajustarFoto()` + `.foto--ajustada`): panorámicas y cuadradas sin recorte; columna `Foto portada` (ej. Onix 6661083786 → foto 2).
- **Velocidad**: solo la 1.ª foto al abrir; caché de Netlify 5 min para `/api/autos`; precarga.
- **Pestañas del Sheet** `Clientes` y `Cuentas` creadas; letras de referencia desde `Cuentas`.
- **Ejemplos y portafolio**: `/demo-azul/` (claro, Chevrolet), `/demo-noir/` (editorial + vitrina animada), `/demo-grafito/` (monocromático, Nissan), `/portafolio/`.
- **Panel del dueño** (otra sesión de Claude, PR #1): `/admin/` y `/admin/autos/`.
