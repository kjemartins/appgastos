# Mis Gastos

Web app para el control de gastos personales. Funciona sin internet y guarda los datos solo en el celular.

Qué hace y cómo está armada: `SPEC.md`. Qué falta: `TASKS.md`.

## Probarla en la computadora

```
cd gastos-app
python -m http.server 8000
```

Abrí http://localhost:8000 en Chrome. Con F12 y el ícono de celular la ves como en el teléfono.

## Publicarla en GitHub Pages (una sola vez)

1. Creá un repositorio en GitHub, por ejemplo `mis-gastos`.
2. Subí todo el contenido de esta carpeta a la raíz del repositorio.
3. En el repositorio: Settings › Pages › Source: "Deploy from a branch", rama `main`, carpeta `/ (root)`. Guardá.
4. A los pocos minutos queda en `https://TU-USUARIO.github.io/mis-gastos/`.

En GitHub solo está el programa. Tus gastos nunca salen del celular.

## Instalarla en Android

1. Abrí la dirección de GitHub Pages en Chrome.
2. Menú ⋮ › "Agregar a pantalla principal" › Instalar.
3. Abrila desde el ícono. Desde ahí funciona sin internet.

## Pasar los datos de la planilla

1. En Google Sheets, abrí la hoja **Historial** y elegí Archivo › Descargar › Valores separados por comas (.csv).
2. En la app: Ajustes › **Importar de Sheets** y elegí el archivo.

## Cuando cambies algo del código

Subí el número de `VERSION` en `sw.js` (por ejemplo de `v1` a `v2`). Si no, el celular sigue mostrando la versión guardada. La versión nueva aparece la segunda vez que abrís la app.

## Respaldo

- **Guardar respaldo**: descarga un `.json` en la carpeta Descargas.
- **Compartir**: lo manda a Drive, WhatsApp, etc. Sale como `.txt` porque Android no deja compartir `.json`, pero se restaura igual.
- Para recuperar todo: Ajustes › Restaurar respaldo (acepta `.json` y `.txt`).
