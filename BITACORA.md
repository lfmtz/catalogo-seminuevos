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
