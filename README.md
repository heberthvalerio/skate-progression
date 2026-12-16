# Skate Progression Lab · PWA

Aplicación estática sin dependencias externas. IndexedDB (`skate-progression`, versión 1) conserva el progreso y el diario. El service worker guarda el shell para funcionar offline. No hay servidor de datos.

## Publicar
1. Crea un repositorio público `skate-progression` en GitHub (Pages gratuito para repos públicos).
2. Sube el contenido de esta carpeta a la raíz (incluye `.nojekyll`).
3. Settings → Pages → Deploy from a branch → main → /(root).
4. Abre la URL HTTPS que muestra Pages en Safari del iPhone. Share → Add to Home Screen → Open as Web App → Add.
5. Abre desde el icono con conexión. Espera a que indique disponible offline. Registra una sesión de prueba y activa modo avión; cierra y vuelve a abrir, verifica sesión.

## Prueba en Mac
`python3 -m http.server 8080` desde esta carpeta. Abre http://localhost:8080. Para iPhone usa HTTPS (no una IP HTTP de la red local).

## Copias
En Diario y calendario exporta JSON y guarda en Files/iCloud Drive. Para migrar desde el HTML anterior, exporta allí e importa aquí. No hay sincronización automática entre dispositivos ni entre orígenes. El navegador puede borrar sus datos; conserva copias externas. El repositorio contiene código, no tu diario.

## Actualizar
Conserva el mismo origen y ruta. Cambia la versión de CACHE en sw.js al cambiar recursos. Si hay cambios de esquema, migra IndexedDB en onupgradeneeded.
