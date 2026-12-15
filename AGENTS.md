# Guía para asistentes de IA (Codex, Antigravity, Claude u otros)

Lee este archivo completo antes de tocar algo. Responde y comenta el código **siempre en español**.

## 1. Regla número uno: deja rastro en `BITACORA.md`

Este proyecto lo trabajan varias IA por turnos (Codex → Antigravity → Claude…). Para que la siguiente
sepa qué pasó, **cada sesión de trabajo agrega una entrada al principio de `BITACORA.md`**, en el mismo
commit que los cambios, con:

- fecha, herramienta (Codex / Antigravity / Claude…) y rama;
- **página(s)** afectadas (ej. `/`, `/demo-noir/`, `/admin/autos/`);
- **elemento(s)** de la página (ej. "tarjeta de auto › franja de financiamiento", "vitrina › miniaturas");
- **archivo(s) y función(es)/selector(es)** tocados (ej. `public/app.js › crearTarjeta()`, `public/styles.css › .tarjeta-datos`);
- qué se cambió y **por qué** (lo que pidió Luis);
- cómo se probó y qué quedó **pendiente o sin probar**.

Usa la plantilla que está al inicio de `BITACORA.md`. Una sesión sin entrada en la bitácora se considera incompleta.

## 2. Qué es el proyecto

Catálogo web de autos seminuevos de **Luis Fernando Martínez** (asesor de ventas, Grupo Izta, Iztacalco, CDMX).
Luis comparte el link por WhatsApp; el cliente ve fotos, precio y ficha, y toca "Me interesa" para escribirle.

- Sitio en vivo: **https://seminuevos-catalogo.netlify.app/** (Netlify, se publica solo al subir a la rama).
- Portafolio de estilos: `/portafolio/` · ejemplos `/demo-azul/`, `/demo-noir/` (con vitrina animada), `/demo-grafito/`.
- Panel del dueño: `/admin/` (mostrar u ocultar agencias) y `/admin/autos/` (subir autos de particulares). Clave `ADMIN_CLAVE`.
- **El repositorio es público**: nunca escribas claves, tokens, el código de acceso ni datos de clientes en el código.

## 3. De dónde salen los datos

Google Sheet `16yCHGb2Fn1t0cWDZOZrOQ9xoRavgGV3opocBjbtC0zU`. El catálogo lo lee desde el servidor
(cuenta de servicio `lector-catalogo@…`). **No cambies nombres de encabezados**: el código busca las columnas por nombre.

| Pestaña | Para qué | Columnas que usa el catálogo |
|---|---|---|
| `Hoja 1` | Inventario de agencias (Mercado Libre). La llena una tarea diaria de Claude en Chrome. | `ID publicación`, `Título`, `Precio (MXN)`, `Km`, `Estado` (`Activa` = se muestra), `Primera vez visto`, `Foto 1`…`Foto 5`, `Cuenta`, `Precio anterior`, `Motor`, `Transmisión`, `Pasajeros`, `Foto portada` |
| `Clientes` | Autos de particulares (solo contado). Se llenan desde `/admin/autos/` o a mano. | `Título`, `Precio (MXN)`, `Km`, `Estado`, `Fecha de alta`, `Foto 1`…`Foto 5`, `Forma de pago`, `Notas internas` (nunca se publican), `Foto portada` |
| `Cuentas` | Agencias: nombre, ID de vendedor, **letra** para la referencia de WhatsApp (N, C, K…), `Mostrar` (Sí/No). | `Cuenta…`, `Letra…`, `Mostrar` |

## 4. Mapa del código

```
public/                      ← lo único que se publica (Netlify: publish = "public")
  index.html                 ← catálogo principal (tema "Dorado")
  app.js                     ← lógica del catálogo (lo comparten todas las páginas)
                               cargarCatalogo(), filtrar(), ordenar(), iniciarFiltros(), aplicar(),
                               pintarDestacados(), crearTarjeta(), montarCarrusel(), ajustarFoto()
  styles.css                 ← estilos base (tokens en :root)
  demo-*/                    ← ejemplos: index.html + config.js (window.CATALOGO) + tema.css + autos.json (copia fija)
  demo-noir/vitrina.js|css   ← vitrina animada de destacados (prototipo)
  portafolio/                ← página que presenta los estilos
  admin/                     ← panel del dueño (agencias y particulares)
netlify/functions/           ← API: /api/autos, /api/login, /api/salir, /api/admin, /api/admin/autos, /api/foto/:nombre
netlify/lib/                 ← autos.mjs (filas → autos), tipos.mjs (SUV/Sedán…), ficha.mjs (motor, transmisión,
                               pasajeros, financiamiento), google.mjs (Sheets), sesion.mjs, visibles.mjs, particulares.mjs
netlify.toml                 ← publicación, encabezados de seguridad (CSP) y noindex
DESPLIEGUE.md                ← guía para Luis (Netlify, Google, columnas, panel)
```

**No usar / no publicar:** `server.js`, `admin/` de la raíz, `*.bat`, `*.vbs`, `scratch/`, `data/` e `index.html`/`app.js`/`styles.css`
**de la raíz**. Son del sistema viejo; Luis pidió no borrarlos todavía.

## 5. Reglas del catálogo (no romper)

- **Primero celular**: se abre desde WhatsApp. Probar a ~390 px de ancho, sin desplazamiento horizontal.
- **Fotos completas, nunca recortadas**: `ajustarFoto()` muestra completa cualquier foto que no tenga la forma del
  recuadro, con relleno difuminado. Si la Foto 1 es un acercamiento, se usa la columna `Foto portada`.
  Las fotos de Mercado Libre se **enlazan**, no se descargan.
- **Seguridad (CSP en `netlify.toml`)**: nada de `<script>` ni `style="…"` en línea; JS y CSS en archivos.
  Asignar estilos desde JS con `el.style.setProperty()` sí está permitido.
- **Datos de la hoja → al DOM con `textContent`**, nunca con `innerHTML` (evita inyección).
- **WhatsApp**: el mensaje incluye `Ref. X-ID` (letra de la cuenta + ID). El **nombre de la agencia no se muestra
  al cliente** ni viaja al navegador.
- **Financiamiento** (`ficha.mjs`): agencia con ≤ 6 años → "Se puede financiar"; > 6 años → "Pregunta por opciones
  de pago"; particulares → "Solo contado".
- No se publican número de serie, teléfonos ni la descripción de la agencia.
- `noindex` + `robots.txt`: el sitio no debe aparecer en buscadores.
- Animaciones cortas y con `prefers-reduced-motion`.
- No hacer scraping de Mercado Libre desde el sitio (eso lo hace la tarea diaria y lo escribe en la hoja).

## 6. Cómo probar

- **Ejemplos (sin claves)**: sirve `public/` con cualquier servidor estático y abre `/demo-noir/`, etc.
  (`npx serve public` o `python3 -m http.server -d public`). Usan su `autos.json`.
- **Catálogo y API reales**: `npx netlify dev` con un archivo `.env` local (nunca se sube; está en `.gitignore`):
  `GOOGLE_SERVICE_ACCOUNT_JSON`, `SESSION_SECRET`, `ADMIN_CLAVE` y, si aplica, `CODIGO_ACCESO` / `PEDIR_CODIGO`.
  Pídeselos a Luis; no los inventes.
- Revisa la consola del navegador (sin errores) y la vista de celular.

## 7. Git: cómo trabajar sin pisarse

- **Antes de empezar**: `git pull` de la rama en la que vas a trabajar y lee las últimas entradas de `BITACORA.md`.
- **Trabaja en una rama propia** con el nombre de la herramienta: `codex/<tema>`, `antigravity/<tema>`.
- La rama que **publica el sitio** es `claude/busy-cannon-8a1mgt` (Netlify). Todo lo que llegue ahí sale en vivo:
  junta tus cambios ahí **solo con el visto bueno de Luis** (por pull request o merge).
- `main` todavía no tiene la versión nueva; no la uses como base hasta que Luis lo indique.
- Commits en español, descriptivos. Nunca subas `.env`, `node_modules/` ni archivos con claves.
- Una sola IA trabaja a la vez sobre la misma rama.

## 8. Pendientes conocidos (actualízalos en la bitácora)

- Pasar la vitrina animada del ejemplo Noir al catálogo principal, si Luis la aprueba.
- Catálogo para una compañera (solo Chevrolet, blanco con azul): faltan sus datos (nombre, WhatsApp, cuentas).
- Inventario de la página de la agencia (https://stellazaragoza.com.mx/seminuevos/): evaluada el 15-dic, sin feed; ver BITACORA.md. Falta que Luis elija la opción.
- Pasar la versión nueva a `main`.
- Asistente de preguntas frecuentes de reglas (sin IA) y formulario de solicitud/cita: Luis pasará las preguntas.
