# Skate Lab V6 — Sprint 4 + Arcade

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

Abrir la ruta `/skate-progression/` que indique Vite. La navegación por hash permite recargar las rutas sin reescrituras del servidor. El resultado compilado queda en `dist/`, listo para GitHub Pages. No se cambia todavía la configuración de Pages ni se publica V6 como producción; el workflow `v6-ci.yml` valida la rama y conserva un artefacto estático de prueba. Para el lanzamiento habrá que cambiar la fuente de Pages a Actions, desplegar `v6/dist` y sustituir cuidadosamente el service worker de V5.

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

- Revisión del diseño y ergonomía con el usuario.
- Workbox/PWA: migración del service worker y validación offline en iPhone.
- Validación de datos reales a partir de un backup del usuario.

## Preview público de prueba

`VITE_PREVIEW=true npx vite build --base=/skate-progression/preview/ --outDir=dist-preview` genera una copia estática para la carpeta `preview/` de Pages. Esta copia usa IndexedDB `skate-lab-v6-preview`, independiente de V5 y V6 final. Los datos registrados en la preview no se trasladan automáticamente a producción; pueden exportarse manualmente.

## Sprint 2: sesiones

El snapshot V1 de V6 incorpora `sessions` con valor por defecto vacío, por lo que los entrenamientos anteriores, copias JSON y migración V5 siguen siendo compatibles. Una sesión tiene bloques ordenados, minutos planificados, estado activo/pausado/terminado y un borrador de intentos por bloque. Las series guardadas se enlazan a la sesión y al bloque en la misma transacción que limpia el borrador. Cada intento se guarda por separado; el indicador de guardado señala cuando ha terminado la escritura. Las notas se guardan después de una pausa breve al escribir y al pausar o registrar la serie.

Hoy genera un plan que se puede ajustar, cambiar de orden, añadir o quitar bloques, y luego iniciar. Durante una sesión se puede cambiar el ejercicio/truco/minutos antes de registrar intentos, saltar o completar bloques, añadir práctica libre y retomar tras una recarga. Se puede terminar anticipadamente sin falsear la ejecución de bloques pendientes. El repaso de un truco dominado ajusta el intervalo solo una vez por día; las series adicionales siguen registrándose como práctica libre. Los minutos son planificados, no un cronómetro ni tiempo medido.

Las sesiones y series previas aparecen en Progreso. El modo offline / instalación V6 sigue pendiente.

## Sprint 3: mapa y rutas

Explorar tiene tres vistas: Mapa (React Flow y Dagre, filtros por familia con bases de otras familias), Ruta (solo los ancestros del truco elegido y lista por niveles) y Lista (búsqueda). El objetivo se guarda en el progreso existente y alimenta las recomendaciones de Hoy. Un truco omitido queda fuera de las sugerencias y de los filtros normales, pero si otro depende de él se conserva en el grafo y se puede reincorporar. Las bases de un truco ya dominado no se exigen otra vez para recomendar una ruta. El catálogo mantiene 47 trucos y 76 conexiones originales. Las dependencias son recomendaciones de aprendizaje, no requisitos rígidos para practicar; la práctica libre sigue disponible.

## Sprint 4: calendario y estadísticas

Progreso se divide en Calendario, Estadísticas e Historial. El calendario agrupa series por su fecha local, sesiones por fecha de inicio, logros por fecha de dominio y el vencimiento vigente de cada repaso (incluye los vencidos en Hoy). Los días de práctica cuentan una serie guardada o al menos un bloque completado; el historial distingue sesiones y series, sin duplicar intentos. No se reconstruyen fechas de repasos antiguos que no están en el snapshot. Los trucos omitidos no se programan aunque se conserva su dominio histórico.

Estadísticas filtra por truco, ejercicio y ventana de 7, 30, 90 días o todo el historial. La tasa suma aciertos y divide por todos los intentos del filtro, no promedia porcentajes de series. Sin intentos se muestra un guion y no un 0% ficticio. Cada barra de evolución corresponde a un día con series (hasta los últimos 12). Las series V5 conservan su conteo agregado; no se inventan intentos individuales. Los minutos de sesión siguen siendo previstos, no medidos. Los datos se derivan del snapshot existente: no se agregó una migración, servidor, dependencia ni servicio de análisis externo.

## Arcade: juegos y récords (anticipado desde la fase 6)

Arcade se añade como quinta sección, independientemente de la fase PWA que aún está pendiente. Incluye doce modos: S.K.A.T.E., Time Attack, Boss Battle, Freestyle Session, Consistency Challenge, Trick Roulette, Perfect Streak, Trick Bingo, Line Challenge, Comeback Challenge, Personal Best y Daily Challenge. La selección usa trucos dominados no omitidos; Freestyle permite también habilidades disponibles y el reto final de Boss utiliza un ejercicio progresivo de un truco pendiente con sus bases listas. Se puede filtrar por lugar (plano sin grinds/slides o todas las familias) y excluir manualmente trucos de una partida. La demo emplea ejemplos y no cuenta como récord ni entrenamiento.

S.K.A.T.E. ofrece fácil 5 rondas/3 intentos, normal 10/2, difícil 15/1 y supervivencia hasta cinco letras. Un fallo de ronda asigna una letra; saltar una ronda no penaliza. Las listas sorteadas no repiten hasta agotar los elegibles. Bingo admite tres en fila, columna o diagonal; Line mide una secuencia completa sin atribuir su fallo a cada truco. Personal Best compara exclusivamente partidas completas de diez intentos del mismo truco. Daily usa fecha local y selección de trucos como semilla; Comeback prioriza los que llevan más tiempo sin práctica registrada. Los juegos indefinidos y Freestyle tienen un límite técnico de 200 rondas/intentos registrados por partida.

El snapshot V1 incluye ahora `arcadeGames` con valor por defecto vacío; las copias anteriores siguen siendo válidas. Cada intento, pausa, calificación y resultado se escribe de forma transaccional en IndexedDB. En juegos temporizados, la duración restante se deriva del tiempo activo persistido; la pausa congela el reloj, y el reloj sigue mientras la partida está activa aunque se salga de la pantalla. El progreso previo, las series de entrenamiento y los intervalos de repaso no se modifican por jugar. Los registros reales de Arcade se consultan en Mis récords y van incluidos en las copias JSON. Hoy puede recomendar práctica adicional para trucos dominados con al menos cinco intentos de juego recientes y menos de 60% de aciertos; no cambia automáticamente el calendario ni la fecha de dominio. Las estadísticas de entrenamiento y Arcade permanecen separadas.

Las recomendaciones de selección y los temporizadores son orientativos; se puede pausar, saltar o finalizar en cualquier momento. La interfaz de instalación/offline sigue pendiente.
