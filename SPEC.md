# Mis Gastos: especificación

Web app instalable (PWA) para registrar los gastos personales mes a mes. Reemplaza la planilla "Control de gastos" de Google Sheets.

## Objetivos

- Cargar y marcar gastos desde el celular Android en 2 o 3 toques.
- Funcionar 100% sin internet. Los datos viven solo en el celular.
- Estadísticas claras de cómo evolucionan los gastos.
- Botonera y categorías editables desde la propia app.

## Fuera de alcance (por ahora)

- Cuentas de usuario, servidor o sincronización en la nube.
- Varias monedas.

## Tecnología

| Parte | Elección | Motivo |
|---|---|---|
| Interfaz | HTML + CSS + JavaScript puro (módulos ES) | Sin compilación ni dependencias; se edita y se publica tal cual |
| Datos | IndexedDB del navegador | Base local, persiste sin conexión |
| Offline | Service worker con caché de la app | Abre sin internet después de la primera visita |
| Instalación | Web App Manifest + íconos | "Agregar a pantalla de inicio" en Chrome Android |
| Hosting | GitHub Pages (gratis, HTTPS) | Solo aloja el programa, nunca los datos |

## Modelo de datos (IndexedDB `mis-gastos`, versión 1)

**grupos** `{ id, nombre, color, orden }`
Por defecto: Hogar (azul), Personales (violeta).

**categorias** `{ id, nombre, grupoId, icono, color, orden, fijo, montoHabitual, activa }`
- `icono`: un emoji.
- `fijo`: si es `true`, se crea sola cada mes nuevo.
- `activa`: si es `false`, no aparece en la botonera pero se conserva el historial.

**gastos** `{ id, mes, categoriaId, monto, vencimiento, estado, fechaPago, notas, creado, actualizado }`
- `mes`: texto `AAAA-MM` (ej. `2026-12`).
- `estado`: `pendiente` o `pagado`. Al marcar pagado se guarda `fechaPago`.
- `vencimiento`: `AAAA-MM-DD` o vacío.
- Índices: `mes`, `categoriaId`.

**ajustes** `{ clave, valor }`
- `ultimoRespaldo`: fecha ISO del último respaldo exportado.
- `mesesGenerados`: lista de meses en los que ya se crearon los gastos fijos.

## Reglas

1. **Mes nuevo automático.** Al abrir la app, si el mes en curso no está en `mesesGenerados`, se crea un gasto pendiente por cada categoría fija y activa que todavía no tenga gasto ese mes. El monto es el último registrado de esa categoría o, si no hay, su `montoHabitual`. Después se agrega el mes a `mesesGenerados`, así borrar un gasto no lo vuelve a crear.
2. **Importar desde Google Sheets.** Se acepta el CSV de la hoja Historial (Archivo > Descargar > CSV). Se busca la fila de encabezados (Mes, Grupo, Categoría, Monto, Vencimiento, Estado, Notas), se convierten "dic 2026" y "$ 480.000" y se crean los grupos y categorías que falten. La importación **reemplaza** todos los gastos y marca como generados los meses importados.
3. **Respaldo.** Exportar genera un JSON con todas las tablas. En Android se ofrece compartirlo (Drive, WhatsApp, etc.) o descargarlo. Importar un respaldo reemplaza todo después de confirmar.
4. **Persistencia.** Al iniciar se pide `navigator.storage.persist()` para que Android no borre los datos. Ajustes muestra si quedó activo.
5. **Recordatorio.** Si hay gastos y pasaron más de 30 días sin respaldo (o nunca se hizo), Inicio muestra un aviso.
6. **Montos** en pesos enteros, formato `es-AR` ($ 480.000).

## Pantallas

**Inicio (mes en curso)**
- Selector de mes con flechas ‹ ›.
- Tarjetas: Total, Pendiente, y una por grupo.
- Barra de progreso de pagado.
- Lista de gastos agrupada por grupo. El círculo de la izquierda alterna pagado/pendiente. Tocar el resto de la fila abre la edición.

**Agregar**
- Botonera de categorías activas: botones grandes con emoji y color, en el orden elegido.
- Al tocar una: hoja inferior con teclado numérico grande, mes, estado, vencimiento y notas.

**Historial**
- Filtros: mes, grupo, estado, y un buscador por categoría o nota.
- Lista agrupada por mes con el total de cada mes.

**Estadísticas** (etapa 2)
- Evolución mensual por grupo, reparto por categoría, aumento de cada gasto contra el mes anterior y contra 12 meses atrás, promedio mensual, mes más caro, proyección anual, vencimientos próximos.

**Ajustes**
- Categorías: crear, editar (nombre, grupo, emoji, color, fija, monto habitual, activa) y reordenar.
- Grupos: crear y editar nombre y color.
- Datos: exportar respaldo, importar respaldo, importar CSV de Google Sheets, estado del almacenamiento, borrar todo.

## Diseño

- Tema oscuro, igual que la planilla: fondo `#0D1117`, superficies `#161B22` y `#1C222B`, texto `#E6EDF3`, texto secundario `#8B949E`.
- Acentos: turquesa `#2DD4BF` (total y acciones), verde `#3FB950` (pagado), amarillo `#F2CC60` (pendiente), azul `#79C0FF` (Hogar), violeta `#D2A8FF` (Personales).
- Pensada para celular: una columna, botones de al menos 44 px, navegación inferior fija, montos grandes.

## Estructura de archivos

```
index.html             estructura y navegación
manifest.webmanifest   datos para instalarla
sw.js                  service worker (offline)
css/app.css            estilos
js/db.js               acceso a IndexedDB y reglas de datos
js/importar.js         lectura del CSV de Sheets y de respaldos
js/app.js              pantallas e interacción
icons/                 íconos de la app
```
