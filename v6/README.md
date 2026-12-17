# Skate Lab V6 — Sprint 1

Rama experimental `v6-redesign`. V5 permanece publicada desde `main` y no se modifica. V6 es una aplicación estática local-first, sin servidor de datos, servicios de hosting externos ni credenciales.

## Desarrollo y pruebas

Se requiere Node.js 22.12+ (CI usa Node 24).

```sh
cd v6
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Abrir la ruta `/skate-progression/` que indique Vite. La navegación por hash permite recargar las rutas sin reescrituras del servidor. El resultado compilado queda en `dist/`, listo para GitHub Pages. No se cambia todavía la configuración de Pages ni se publica V6; el workflow `v6-ci.yml` valida la rama y conserva un artefacto estático de prueba. Para el lanzamiento habrá que cambiar la fuente de Pages a Actions, desplegar `v6/dist` y sustituir cuidadosamente el service worker de V5.

## Arquitectura

- `src/domain`: contratos Zod, migración pura, progresión y planificador de repasos.
- `src/data`: catálogo de V5 conservando 47 IDs, dependencias, ejercicios y enlaces de tutoriales.
- `src/storage`: repositorio IndexedDB vía Dexie, estado de interfaz Zustand.
- `src/app`: pantallas Hoy, Explorar, Entrenar y Progreso, navegación hash.
- `e2e`: flujos de carga móvil, registro de intentos, migración y navegación.
- React, TypeScript estricto, Vite y Tailwind. Dependencias fijadas y lockfile incluido.

## Persistencia y migración

La base nueva `skate-lab-v6` conserva un snapshot validado bajo la clave `state`. En la primera ejecución, lee sin escribir la base V5 `skate-progression`, store `progress`, clave `state`, o el fallback localStorage `skate-progression-lab-v1`. Las series antiguas tienen 10 intentos y un conteo de aciertos; no se inventan resultados individuales (`results: null`). Se conserva el snapshot original, fechas de dominio, selección, exclusiones y notas. La migración es idempotente: después de inicializar V6 no vuelve a importar V5. Si se detecta un dato inválido, se informa del error y no se inicializa V6 sobre datos incompletos. El usuario puede exportar/importar copias JSON (V5 o V6).

Los datos de IndexedDB se limitan al mismo navegador/origen. En otro dispositivo o al probar en localhost, se necesita importar una copia. No hay sincronización automática. V5 y V6 no sincronizan cambios entre sí.

## Retención

Intervalos 1, 3, 7, 14, 21, 30 días. Al menos 5 intentos; 80%+ aumenta el intervalo, 60–79% lo reduce, menos de 60% vuelve a un día. Solo un repaso programado por truco y fecha; la práctica libre continúa disponible. El dominio histórico no se elimina si baja el rendimiento. Son heurísticas ajustables, no umbrales validados científicamente.

## Pendiente antes de publicar

- Sesiones completas con bloques editables, calendario y estadísticas detalladas.
- Árbol React Flow con dependencias recomendadas y recorridos opcionales.
- Revisión del diseño y ergonomía con el usuario.
- Workbox/PWA: migración del service worker y validación offline en iPhone.
- Validación de datos reales a partir de un backup del usuario.

## Preview público de prueba

`VITE_PREVIEW=true npx vite build --base=/skate-progression/preview/ --outDir=dist-preview` genera una copia estática para la carpeta `preview/` de Pages. Esta copia usa IndexedDB `skate-lab-v6-preview`, independiente de V5 y V6 final. Los datos registrados en la preview no se trasladan automáticamente a producción; pueden exportarse manualmente.
