---
name: CEOUBB Design System
description: CEOUBB campus with a navy navigation rail, white paper surfaces, section dividers, an illustrated entry and a chronological student agenda.
colors:
  primary: "oklch(0.5 0.19 258)"
  primary-active: "oklch(0.43 0.17 258)"
  primary-wash: "oklch(0.5 0.19 258 / 0.08)"
  primary-tint: "oklch(0.5 0.19 258 / 0.13)"
  canvas-soft: "oklch(0.971 0.006 252)"
  navigation: "oklch(0.265 0.061 256)"
  navigation-text: "oklch(0.93 0.02 251)"
  navigation-muted: "oklch(0.81 0.035 251)"
  surface: "#ffffff"
  ink: "oklch(0.245 0.045 257)"
  ink-secondary: "oklch(0.385 0.037 257)"
  ink-muted: "oklch(0.48 0.031 257)"
  ink-faint: "oklch(0.517 0.026 257)"
  hairline: "oklch(0.2 0.01 265 / 0.09)"
  control-border: "oklch(0.64 0.01 265)"
  fill-quiet: "oklch(0.2 0.01 265 / 0.05)"
  fill-quiet-strong: "oklch(0.2 0.01 265 / 0.09)"
  danger: "oklch(0.52 0.2 27)"
  danger-wash: "oklch(0.52 0.2 27 / 0.09)"
  state-ok: "oklch(0.42 0.11 155)"
  state-pending: "oklch(0.47 0.11 65)"
  tone-sky: "#38bdf8"
  tone-emerald: "#10b981"
  tone-gold: "#f59e0b"
  tone-red: "#e31b23"
  tone-teal: "#0d9488"
  tone-purple: "#8b5cf6"
typography:
  page-title:
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.026em"
    fontVariation: "opsz auto"
  section-title:
    fontFamily: "Inter, sans-serif"
    fontSize: "19px"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  card-title:
    fontFamily: "Inter, sans-serif"
    fontSize: "18px"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.018em"
  item-title:
    fontFamily: "Inter, sans-serif"
    fontSize: "16px"
    fontWeight: 650
    lineHeight: 1.4
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Inter, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  lead:
    fontFamily: "Inter, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Inter, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    letterSpacing: "-0.005em"
  metadata:
    fontFamily: "Inter, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  tab-label:
    fontFamily: "Inter, sans-serif"
    fontSize: "12px"
    fontWeight: 650
    letterSpacing: "0.02em"
    fontFeature: '"lnum", "pnum"'
rounded:
  xs: "5px"
  sm: "7px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  xxs: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  xxl: "28px"
  page: "32px"
  gutter: "36px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "0 18px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.primary-active}"
    textColor: "{colors.surface}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "0 18px"
    height: "40px"
  button-quiet:
    backgroundColor: "{colors.fill-quiet}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.sm}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  header-search:
    backgroundColor: "{colors.fill-quiet}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.md}"
    height: "40px"
  side-item:
    textColor: "{colors.navigation-text}"
    rounded: "{rounded.md}"
    padding: "9px 12px"
    height: "44px"
  side-item-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
  sheet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  course-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "18px 20px 0"
  divider-tab:
    typography: "{typography.tab-label}"
    padding: "0 12px"
    height: "24px"
  classroom-top:
    rounded: "{rounded.xl}"
    padding: "14px 32% 24px 28px"
  course-tabs:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "6px 14px 0"
    height: "58px"
  agenda-sheet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  agenda-summary:
    padding: "16px 18px"
    minHeight: "84px"
  pending-stack:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  pending-row:
    rounded: "{rounded.md}"
    padding: "10px"
    height: "60px"
  communications-row:
    rounded: "{rounded.md}"
    padding: "12px"
    height: "64px"
  conversation-sheet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    width: "clamp(340px, 38%, 440px)"
  message-bubble:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "9px 14px 10px"
  message-bubble-own:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "9px 14px 10px"
  message-input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "10px 16px"
    height: "42px"
  notification-row:
    rounded: "{rounded.md}"
    padding: "10px 12px 10px 6px"
    height: "60px"
---

# Design System: CEOUBB

## Overview

**Creative North Star: "Separadores de archivador"**

A section keeps its color from the course list through the calendar and classroom. The course code moves from its cover into the classroom breadcrumb. White sheets sit on a cool paper workspace beside a navy navigation rail.

La densidad es de herramienta de trabajo: títulos de 32px, cuerpo de 14px, filas de 38 a 58px. Inter con eje óptico organiza todo el campus; el azul UBB queda reservado para acciones e indicadores de estado, y el color de sección nunca compite con él porque identifica, no ordena.

**Alcance y fuente:** `app/globals.css` declara los tokens en `:root:has(.app-shell, .policy-page, .public-page)`, de modo que el campus, las páginas públicas de ayuda y políticas, la página 404 y el error del sistema comparten el sistema, y los diálogos y hojas montados en `body` lo heredan. `app/campus.css` compone el campus; `app/campus-base.css` contiene la base de componentes que consume esos tokens y `app/mobile-shell.css` el comportamiento móvil. `app/layout.tsx` carga Inter con eje `opsz` y sin precarga. El código construido prevalece sobre las capturas en `.impeccable/review`.

The entry screen uses Merriweather for titles and Manrope for controls. Reuse the Biobío landscape on the right of the campus greeting. Set the name and academic period on warm paper. Keep the campus greeting short so the next deadline and course list are immediately visible. Keep the independent platform disclosure and inactive store marks visible.

**Key Characteristics:**

- Escritorio gris frío (`canvas-soft`) y hojas blancas sin borde con sombra en capas.
- Section colors connect course covers, classroom headers and calendar events.
- El tono de sección es idéntico como pestaña, marca del riel, bloque de calendario y chip de publicación.
- Azul UBB sólo para acciones y estado; nunca como decoración ni como color de sección.
- Inter con tamaño óptico; cifras tabulares para datos y proporcionales para identificadores.

## Colors

Neutros fríos casi sin croma, un azul institucional para actuar y un conjunto acotado de tonos de sección que pertenecen a los datos, no a la interfaz.

### Primary

- **Azul UBB** (`primary`): botones principales, enlaces de acción ("Entrar al aula", "Ver calendario"), foco, cursor de texto y controles nativos mediante `accent-color`. `primary-active` oscurece el hover.
- **Velo azul** (`primary-wash`, `primary-tint`): selección clara en listas (día elegido del calendario, conversación abierta en Avisos y mensajes), campana abierta y hover de las acciones azules del panel de notificaciones. Las filas no leídas no se tiñen: el no leído es un punto.

### Secondary

- **Tonos de sección** (`tone-sky`, `tone-emerald`, `tone-gold`, `tone-red`, `tone-teal`, `tone-purple`): el color académico que el docente elige para la sección. Llega como `--course-tone` en línea y se deriva en tres mezclas OKLCH: `--tone-wash` (15% con blanco) para pestaña, portada y cabecera de aula; `--tone-wash-strong` (26%); `--tone-ink` (52% con tinta casi negra) para texto e iconos sobre el tinte. El indicador de pestaña activa del aula y la marca del riel usan el tono puro.

### Neutral

- The workspace uses `canvas-soft`, the toolbar uses `surface`, and the rail uses `navigation` with dedicated light text tokens.
- **Hoja** (`surface`): fichas, paneles, listas, diálogos, campos y la tira de pestañas del aula.
- **Tinta** (`ink`, `ink-secondary`, `ink-muted`, `ink-faint`): título y cuerpo, texto secundario, metadatos, separadores tipográficos y marcadores de posición.
- **Rellenos tranquilos** (`fill-quiet`, `fill-quiet-strong`): buscador de cabecera, filtro de cursos, botones discretos, hover de filas y fondo del conmutador de vista.
- **Línea fina** (`hairline`): sombra de 0.5px bajo la cabecera y sobre la navegación inferior; anillo de 0.5px dentro de las sombras de hoja. `control-border` delimita campos nativos.
- **Peligro** (`danger`, `danger-wash`): eliminar, urgencia de evaluaciones de hoy o próximas, contador de notificaciones de la cabecera y avisos de error en Avisos y mensajes.
- **Estado escrito** (`state-ok`, `state-pending`): verde y ámbar oscuros, sólo como color de texto o de icono, nunca como fondo. `state-ok` marca lo correcto, abierto o al día (el icono de "Todo al día"); `state-pending` marca lo pendiente ("Por responder" en el directorio del docente, el contador de caracteres del compositor). Viven como `--state-ok` y `--state-pending` en el bloque de tokens de `app/globals.css`; dentro de ese bloque los alias heredados `--academic-emerald-deep`, `--shield-red` y `--shield-red-deep` apuntan a `--state-ok` y `--danger`, de modo que ningún componente del campus conserve verdes o rojos propios. Los avisos en línea (falta configurar algo, ramo archivado) son relleno tranquilo con el icono en `state-pending`, sin borde ni fondo ámbar.

### Named Rules

**La Regla del Azul que Actúa.** El azul aparece sólo donde hay una acción o un estado: botón, enlace, foco, selección, día de hoy, no leído. Si un elemento azul no se puede pulsar ni comunica estado, es un error.

Keep each section tone consistent across the rail, cover, classroom, calendar and publications.

## Typography

**Display Font:** Inter mediante `--font-inter`, con respaldo -apple-system, BlinkMacSystemFont, Segoe UI y Roboto. `--font-display` apunta a la misma familia dentro del campus.
**Body Font:** Inter, la misma familia, con `font-optical-sizing: auto`.

**Character:** una sola familia que cambia de carácter con el tamaño gracias al eje óptico: compacta y firme en los títulos, abierta y legible en el texto de 13 y 14px. Los títulos llevan tracking negativo; los pesos intermedios (550, 650) separan jerarquías sin saltos bruscos.

### Hierarchy

- **Page title** (700, 32px, 1.15) for the campus greeting and view titles.
- **Section title** (650, 19px, 1.3): encabezados de bloque del dashboard, columnas del aula y grupos de recursos.
- **Card title** (650, 18px, 1.3): nombre del curso en la ficha y título de la próxima evaluación.
- **Item title** (650, 16px, 1.4): publicaciones.
- **Lead** (400, 15px, 1.5): descripción bajo el título de página, máximo 72ch.
- **Body** (400, 14px, 1.5): navegación, docente, filas y formularios.
- **Metadata** (400, 13px, 1.45): sección, período, actividad, breadcrumb.
- **Tab label** (650, 12px, tracking 0.02em): código de asignatura en la pestaña del separador.

### Named Rules

**La Regla de las Dos Cifras.** Fechas, notas, contadores, horas y tablas usan `--num` (`lining-nums tabular-nums`) o `.num`. Los identificadores (código de asignatura, número de sección, período en el encabezado, campos de fecha) usan `lining-nums proportional-nums`: se leen como nombres, no como columnas.

**La Regla de la Fecha de Calendario.** Las únicas mayúsculas del campus son las abreviaturas de día y mes que forman una fecha: las hojas de fecha de la agenda del dashboard (11px y 10.5px), y en el calendario la cabecera de días de la cuadrícula horaria, el encabezado de días del mes, la tira semanal del teléfono y las hojas de fecha de la agenda (11px, peso 600, tracking 0.04em; 10px con tracking 0.02em en la semana compacta del teléfono). El mes mínimo usa iniciales de una letra (L, M, X, J, V, S, D) a 11px sin tracking. Siempre acompañan a un número de día; son el formato de una hoja de calendario, no rótulos sobre títulos.

**La Regla de la Escala Local del Calendario.** El calendario usa tamaños fuera de la jerarquía del campus y los mantiene dentro de `.planner`: 11px para zona horaria, horas del canal, abreviaturas, "más" y título mínimo de bloque; 10px para la píldora de la hora actual y, en la semana compacta del teléfono, para zona, horas y abreviaturas; 11.5, 12.5 y 13.5px para chips, detalles de bloque y controles; el título del rango a 19px peso 650 con tracking -0.018em en escritorio y 21px peso 700 en el teléfono; cifras de fecha de 22px (agenda), 19px (cabecera de la cuadrícula y agenda del teléfono), 17px (tira semanal), 15px (semana y mes del teléfono), 13px (mes) y 12.5px (mes mínimo). Es una excepción local registrada, no una ampliación de la escala: no extender estos valores a otras superficies.

## Layout

The desktop toolbar is 64px high plus safe area. The rail scales between 232px and 276px. The workspace has a maximum width of 1360px.

The course list and agenda share a row. The agenda takes 32% of the workspace with a minimum of 330px. At widths up to 1200px it takes 314px. Below 901px the rail becomes an overlay and upcoming work precedes the course list.

At widths up to 767px the bottom navigation reserves 58px plus the safe area. A disclosure keeps the first date visible and lets the reader expand later dates. An empty agenda follows the course list.

The planner manages its own scroll area and collapses the calendar sidebar when its container is narrower than 880px.

## Elevation & Depth

La profundidad viene de la diferencia entre escritorio y hoja más una sombra en capas que incluye un anillo de 0.5px en lugar de borde. Toda superficie elevada pierde el borde y gana `--shadow-1`; popovers, paleta de comandos y diálogos suben a `--shadow-2`. Las fichas de curso usan `drop-shadow` en lugar de `box-shadow` para que la sombra siga el contorno de la pestaña que sobresale.

### Shadow Vocabulary

- **Hoja** (`0 0 0 0.5px oklch(0.2 0.01 265 / 0.09), 0 1px 2px oklch(0.2 0.01 265 / 0.06), 0 6px 16px -6px oklch(0.2 0.01 265 / 0.12)`): paneles, listas, publicaciones, tablas y el destino activo del riel.
- **Hoja levantada** (`0 0 0 0.5px oklch(0.2 0.01 265 / 0.09), 0 2px 4px oklch(0.2 0.01 265 / 0.05), 0 10px 24px -6px oklch(0.2 0.01 265 / 0.12)`): hover de botones secundarios y del menú de importación; en reposo, la columna de conversación de escritorio y el botón circular que baja al último mensaje.
- **Flotante** (`0 0 0 0.5px oklch(0.2 0.01 265 / 0.1), 0 6px 14px oklch(0.2 0.01 265 / 0.07), 0 24px 56px -12px oklch(0.2 0.01 265 / 0.24)`): popovers, paleta, diálogos y riel superpuesto.
- **Control** (`0 0 0 0.5px oklch(0.2 0.01 265 / 0.16), 0 1px 1.5px oklch(0.2 0.01 265 / 0.08)`): botón secundario, tecla del buscador, opción elegida del conmutador.
- **Separador** (`drop-shadow(0 0 0.5px oklch(0.2 0.01 265 / 0.24)) drop-shadow(0 4px 8px oklch(0.2 0.01 265 / 0.08))`, en hover `0 10px 18px` a 0.11): ficha de curso con su pestaña y pila de sección en Avisos y mensajes.
- **Burbuja** (`0 0 0 0.5px var(--hairline), 0 1px 1.5px oklch(0.2 0.01 265 / 0.06)`): burbuja entrante de un mensaje sobre el escritorio; la burbuja propia, azul, no lleva sombra.
- **Foco de campo** (`0 0 0 4px oklch(0.5 0.19 258 / 0.22)`): halo azul de campos enfocados junto con el borde azul.
- **Anillo de foco** (`--focus-outline`, 2px sólido en `primary`): foco de teclado de botones, enlaces y resúmenes plegables. Dentro de carriles con desplazamiento, como las pestañas del aula, el anillo se dibuja hacia adentro con radio `md` para que el recorte no lo corte.

### Named Rules

**La Regla de la Hoja sin Borde.** Una superficie elevada nunca lleva borde visible; su límite es el anillo de 0.5px de la sombra. Los únicos bordes son los de campos nativos (incluida la línea inferior de 1.5px del título en la creación rápida), el borde tonal de 1px de los bloques del calendario y de su copia al moverlos, el anillo de 1.5px del marcador de bloque hecho y el borde izquierdo de 1px en línea fina de cada columna de día de la cuadrícula horaria. La retícula del mes y las líneas de hora se dibujan con sombras interiores y gradientes, no con bordes.

**La Regla sin Divisores.** Ni cabecera, ni riel, ni pie, ni filas de lista usan líneas divisorias; la separación se logra con espacio, con la diferencia entre escritorio y hoja o con la sombra de 0.5px de la cabecera.

## Shapes

Use the shared radius scale for details, quiet actions, controls, sheets and large surfaces.

The course cover and tool strip form a single header. The active tab uses a blue underline with a shared view transition.

## Components

### Buttons

- **Shape** uses the medium radius with a minimum height of 40px and 44px for touch.
- **Primary:** azul UBB con texto blanco, padding horizontal de 18px, sombra corta azulada e inserto de luz de 0.5px; hover a `primary-active`.
- **Secondary:** hoja blanca con sombra de control; en hover sube a hoja levantada sin cambiar de color.
- **Quiet:** relleno tranquilo con texto secundario y radio de 7px para paginación, filtros y acciones de contenido; la acción de eliminar es transparente en `danger` y se separa 24px de las demás.
- **Press:** `scale(0.97)` con transición de 0ms; deshabilitado a opacidad 0.45. Las transiciones nombran propiedades concretas (fondo, sombra, color, transformación) con 140ms `cubic-bezier(0.22, 1, 0.36, 1)`.

### Cards / Containers

- **Corner style** uses the large radius.
- **Background:** hoja blanca sobre escritorio gris.
- **Shadow Strategy:** hoja; flotante para lo que se superpone (ver Elevation & Depth).
- **Border:** ninguno.
- **Internal Padding:** 20 a 22px en publicaciones, 18px en la próxima evaluación, 28px en estados vacíos del aula.

### Inputs / Fields

- **Style** uses a white background, a native field stroke in `control-border` and the medium radius.
- **Focus:** borde azul y halo de 4px; los controles enfocados no animan. El filtro de cursos y el buscador de cabecera son rellenos tranquilos sin borde que pasan a hoja con halo al enfocarse.

### Navigation

- The navy rail uses light labels and a solid blue active destination. Keep course links available on the dashboard and in other views. Show the section color and name. Include the code and section for repeated names.
- The white toolbar contains search, notifications and the account menu. Omit repeated titles on the dashboard, in the classroom and in course management.
- Mobile navigation reserves the bottom safe area. Color and icon weight distinguish the current destination.

### Course Card (signature)

Each course has a single focusable card. Fit as many columns as the available width allows. Use the catalog code and section as real text. The course tone and a deterministic pattern derived from the subject code form the cover. Reuse that cover inside the classroom. It requires no image asset or manual assignment. Keep the name and section legible when colors repeat. Show activity counts only when there are publications. Keep dates in the agenda. Reveal the optional course filter on demand. Search matches subject, code, section and teacher.

### Classroom Divider (signature)

Give the classroom the same cover as its course card. Show the back link and code, then the title, section, term and teacher. Place teacher actions outside the graphic area. The main column contains search, collapse controls, and the sections. Place the meeting link above announcements beside the content on wide screens and before the content on narrow ones.

### Administrar ramos

Align the section picker with the top of the course editor. Group the code, section and period under the course name. Place the classroom shortcut beside the name. Keep the selected tab visible above its fields. On phones, scroll the section picker horizontally and stack form fields.

### Agenda

Show the next deadline or assessment first, followed by up to three dates and a calendar link. Use Santiago time. Combine a dated assessment and its published deadline only when section, title and day match. Use a consistent date, title and course layout for every row. Expand one row at a time for the countdown, weight, time and classroom action when available. A date alone does not imply that a submission is missing.

### Páginas públicas y estados del sistema

Ayuda, contacto, preguntas frecuentes y políticas son documentos de lectura: cabecera con la marca y "Volver al portal" como botón secundario, y una hoja de 48 por 56px de padding con títulos de 34px, párrafos de 16px con interlineado 1.65 y medida de 68ch. El índice de cláusulas es una rejilla tranquila sobre el escritorio con destinos de 32px. La página 404 y el error del sistema usan la misma silueta de separador: una hoja con la pestaña "Error 404" o "Error del sistema", título de 30px y dos acciones, la principal en azul.

### Estados como texto

Rol, estado de período, estado de corrección, tipo de recurso, tramo de beneficio y suma de ponderaciones se escriben como texto de 12.5 a 13px: neutro para lo descriptivo, verde (`state-ok`) para lo correcto, abierto o al día, ámbar (`state-pending`) para lo pendiente, como "Por responder", y `danger` para lo vencido. No se dibujan como píldoras. Las acciones de contenido ("Modificar", "Eliminar") quedan visibles en cada publicación; "Eliminar" se separa 24px, va en `danger` y siempre pide confirmación en línea.

### Calendar

**Agenda y línea de tiempo.** La cabecera de página lleva "Calendario", un resumen de una línea del período visible y "Nuevo bloque". Debajo, una barra de una sola línea: "Hoy", flechas de período, el título del rango (que abre el selector de fecha) y el conmutador de vista. A la izquierda, una columna de 272px sobre el escritorio, como el riel, con el mes mínimo, "Lo que viene" y "Ramos"; a la derecha, la hoja de la vista. "Lo que viene" es una hoja con las evaluaciones y entregas de los próximos 28 días (máximo 8): marca de separador, título, ramo, cuenta regresiva en `danger` si es hoy o pronto y la acción "Planificar estudio", que en escritorio aparece al pasar o enfocar la fila. "Ramos" filtra por sección en filas de 34px; un ramo oculto pasa a tinta tenue y su marca queda como contorno de 1.5px en su tono. La columna se pliega a mano, la elección se guarda en el dispositivo y desaparece sola cuando el contenedor `planner` mide menos de 880px.

**Vistas.** Día, semana, mes y una agenda continua de cuatro semanas; la vista elegida se guarda en el dispositivo. El conmutador es un relleno tranquilo fuerte con la opción elegida como hoja de control.

**Cuadrícula horaria.** De 08:00 a 21:00, filas de 48px y canal de horas de 58px. Las horas y las medias horas, más tenues, se dibujan con gradientes en `--planner-line` (tinta al 7.5%). La cabecera de días y la franja de entregas quedan fijas dentro del desplazamiento: evaluaciones y entregas son chips de 24px en `--tone-wash` (`--tone-wash-strong` para evaluaciones), nunca bloques entre las horas, y la franja se pliega. Hoy lleva su número en un círculo azul de 34px y un velo azul tenue en la columna; los fines de semana, un gris aún más tenue. La hora actual es una línea `danger` de 2px con un punto de 10px, por debajo de los bloques, y una píldora `danger` con la hora en el canal. La parte transcurrida de hoy queda bajo un velo del escritorio al 60%. Una hora libre muestra velo azul y un signo más al pasar o enfocar.

**Bloques.** Superficie tonal plana: `--course-tone` al 13% con blanco, borde de 1px al 26% y radio `sm`, sin franja lateral, sombra ni pulso. El bloque en curso sube al 20% con borde al 44%. Un marcador circular de 14px (18px con puntero grueso) con anillo de 1.5px marca el bloque como hecho, que baja a opacidad 0.55 con el título tachado. El contenido responde a consultas de contenedor por alto (una sola línea bajo 34px, título en dos líneas desde 44px, segundo detalle desde 72px, cuatro líneas desde 96px) y por ancho (sin hora de término bajo 86px, sin eliminar bajo 72px, sin hora ni detalle bajo 52px, sin marcador y con título de 11px bajo 44px). Al crear, la vista previa es azul UBB con hoja levantada; al mover o redimensionar, una copia tonal con borde al 52% y sombra flotante, mientras el original queda a opacidad 0.35. El borde inferior redimensiona; con puntero grueso el asa mide 14px y queda siempre visible, y el área táctil de eliminar crece a 44px; eliminar siempre pide confirmación.

**Mes.** Hoja con retícula interna de línea fina hecha con sombras interiores; celdas de 118px como mínimo y fines de semana con un 40% de escritorio. El día elegido lleva `primary-wash` y un anillo interior de 1.5px de `primary` al 55%; el número de hoy es un círculo azul de 26px. Evaluaciones y entregas son filas de 20px en `--tone-wash`; los bloques, un punto de 6px en su tono. Bajo el mes, la lista del día elegido.

**Agenda.** Una sola hoja con los días de cuatro semanas: hoja de fecha de 52px con la abreviatura en mayúsculas y el número de 22px, en azul si es hoy; un día sin actividad se escribe en tinta tenue.

**Popovers.** Creación rápida (344px), detalle académico (328px), selector de fecha (300px) y atajos (288px) usan la capa superior nativa: hoja con radio `lg` y sombra flotante, sin fondo que bloquee. La creación rápida abre junto al rango elegido; el detalle académico ofrece "Ir al aula" y "Planificar estudio".

**Teléfono.** Hasta 767px el `h1` queda oculto a la vista y el resumen desaparece; el título del rango pasa a barra de aplicación (21px, peso 700) al frente de la barra y el conmutador ocupa su propia fila. "Nuevo bloque" se convierte en un botón flotante de 56px con radio `xl` y sombra azulada sobre la navegación inferior. La vista de día suma una tira semanal (abreviatura de 11px, número de 17px en círculo de 38px y puntos de 5px por ramo; el día elegido en `primary-tint`, hoy en azul pleno) y oculta la cabecera de la cuadrícula, porque la tira ya nombra el día. Las filas miden 54px y el canal 46px; la semana compacta baja el canal a 38px, usa 10px en zona, horas y abreviaturas y reduce los chips al icono. En el mes las celdas miden 54px, los eventos pasan a puntos de 5px y la selección pasa al número. Los popovers se vuelven hojas inferiores a todo el ancho, de 88dvh como máximo, con radio `xl` arriba, agarradera de 36 por 4px y fondo oscurecido al 32%; sus acciones crecen a 44px. Crear un bloque abre directamente el diálogo completo.

**Controles.** `--planner-control` mide 36px con puntero fino y 44px con puntero grueso (Hoy, flechas, rango y conmutador); los días del mes mínimo pasan de 32 a 40px.

**Movimiento.** Sólo donde explica un cambio: el indicador del conmutador se desliza con resorte 340/28; el período nuevo entra 30px desde el lado hacia el que se avanzó (240ms, `--ease-out-quint`) mientras el canal de horas queda quieto; el gesto horizontal sigue al dedo y se asienta en 220ms; los bloques entran desde `scale(0.96)` en 180ms y salen a `scale(0.97)` en 120ms; la marca de hecho aparece con resorte 620/26; los popovers suben 6px desde `scale(0.98)` y las hojas del teléfono 32px, ambos con `@starting-style`; el velo transcurrido avanza en 600ms. Con movimiento reducido los bloques y la marca cambian sin transición, el `MotionConfig` del portal anula los resortes y el campus fija transiciones y animaciones a 0ms.

**Carga.** `CalendarSkeleton` monta la cabecera, la barra, el mes mínimo y la lista de ramos reales en la vista y el panel guardados en el dispositivo; sólo "Lo que viene" y los bloques son huesos.

### Avisos y mensajes

**Estructura.** Cabecera de página con un resumen de una línea y, si hay pendientes, "Marcar todo como leído" como botón secundario de 36px. Debajo, dos bloques separados 36px (32px en el teléfono): "Sin leer" y "Historial", en `section-title`; la cuenta de "Sin leer" va a 15px peso 600 en tinta tenue y en cifras tabulares.

**Banda sin leer.** Cada sección con novedades es un separador apilado: hoja blanca con la esquina superior izquierda recta, sombra de separador y la pestaña de 24px con el código. La cabecera de 50px en `--tone-wash` lleva el nombre (15px, 650, una línea), "N nuevos" (13px, 550) y la acción de marcar la sección como leída (36px; 44px con puntero grueso), todo en `--tone-ink`. Las filas miden 60px (68px en el teléfono): marca, título de 15px peso 600 y detalle de 13px a dos líneas como máximo, y la hora de 12.5px a la derecha. Se ve la primera novedad; detrás asoman una hoja de 7px con sangría de 16px (escritorio al 45%) y, con dos o más ocultas, otra de 6px con sangría de 32px (escritorio al 80%). "Ver N más" despliega hasta cuatro y el resto se cuenta en una línea de 12.5px. Las pilas forman una rejilla `auto-fill` de 300px como mínimo con 46px entre filas, para la pestaña, y 20px entre columnas; una columna en el teléfono. Sin pendientes, una hoja "Todo al día" con el icono en `state-ok`.

**Historial.** Un conmutador "Todo", "Avisos", "Mensajes" en relleno tranquilo fuerte de 36px (40px y a todo el ancho en el teléfono) con la opción elegida como hoja de control. "Todo" y "Avisos" listan sólo lo ya leído: lo nuevo vive en la banda. Van en una sola hoja agrupados por día, con rótulos de 12.5px peso 600 en tinta tenue ("Hoy", "Ayer" o el día con fecha larga) que quedan fijos bajo la cabecera al desplazar. "Mensajes" es el directorio: buscador de 40px en relleno tranquilo y la lista completa de conversaciones. Las filas miden 64px (68px en el teléfono): marca de 36px, título de 15px peso 500, vista previa de 14px y metadatos de 13px, con la hora relativa a la derecha ("Ahora", "Hace N min", la hora, "Ayer", el día de la semana o la fecha corta). Una conversación sin leer sube el título a 650 y la vista previa a tinta plena; la abierta lleva `primary-wash`. La marca va en `--tone-wash` con su contenido en `--tone-ink`: un cuadrado `md` con el icono del tipo de publicación para los avisos y un círculo con las iniciales para las conversaciones.

**La Regla del Punto Donde Cabe.** La columna inicial de 10px con el punto azul de 9px existe sólo donde una fila puede estar sin leer: el directorio de conversaciones y la campana. Las filas del historial de avisos, que siempre están leídas, no reservan esa columna. El punto lleva nombre accesible ("Sin leer", "No leído").

**Conversación.** Desde 768px la rejilla abre una segunda columna de `clamp(340px, 38%, 440px)` a 24px del historial: una hoja fija bajo la cabecera, con radio `xl`, sombra de hoja levantada y alto `min(100dvh - cabecera - 48px, 900px)`. Su cabecera de 68px va en `--tone-wash`: marca de 38px sobre blanco, título de 16px peso 650 y contexto de 12.5px, en `--tone-ink`. El historial es escritorio (`--paper`), y sobre él las entrantes son hojas blancas con sombra de burbuja y las propias, azul UBB con texto blanco y selección invertida; texto de 15px con interlineado 1.45. Los mensajes del mismo autor con menos de 10 minutos entre sí forman una tanda (82% de ancho, 86% en el teléfono; 3px entre burbujas y 14px entre tandas), y la tanda ajena lleva el nombre del autor a 12px peso 600. Cada día abre con un separador fijo centrado (12px, 600, sobre una píldora del color del escritorio) y "Mensajes nuevos" (12px, 650, azul) precede al primer mensaje ajeno sin leer. Bajo cada tanda, la hora del último mensaje a 11.5px, con " · Enviado" en la última propia ya entregada; mientras se envía, la burbuja baja a opacidad 0.62 con "Enviando…". Un círculo de 36px con hoja levantada baja al último mensaje.

**Compositor.** Campo nativo con borde de 1px en `control-border`, radio `xl`, 15px (16px en el teléfono para que el sistema no amplíe) que crece con `field-sizing: content` de 42 a 168px; sin ese soporte, `@supports not (field-sizing: content)` lo fija en 86px. Enviar es un círculo azul de 42px que, desactivado, pasa a relleno tranquilo fuerte. Con puntero fino Enter envía y Mayús + Enter agrega una línea, y sólo entonces se muestra esa pista; con puntero grueso Enter siempre agrega una línea. Los errores van en `danger-wash` con icono `danger`.

**Teléfono.** Bajo 768px la conversación es una capa a pantalla completa sin radio ni sombra: la cabecera suma el área segura, "Volver" de 44px reemplaza a cerrar y el compositor descuenta el área segura inferior. Mientras está abierta, el documento no se desplaza y la cabecera y la navegación inferior se ocultan cuando la capa termina de entrar (360ms).

**Campana.** En escritorio, un popover de 400px como máximo con radio `lg`, sombra flotante y alto `min(72vh, 580px)`; en el teléfono, una hoja inferior de vaul a todo el ancho, de 88dvh como máximo, con radio `xl` arriba, título de 19px peso 700, acciones de 44px y filas de 64px. Encabezado "Notificaciones" (16px, 650) con "Marcar todas como leídas" en azul. Las filas se agrupan en "Sin leer" y "Anteriores", o "Recientes" cuando no hay pendientes, con rótulos de 12.5px peso 600 en tinta tenue; cada fila mide 60px con la columna del punto, marca de 34px, título de 14.5px (500; 650 sin leer), detalle de 13px y hora de 12px. Cierra con "Ver todas las notificaciones" (48px, azul) sobre escritorio al 55%. El icono de la campana pasa a relleno con pendientes y el contador `danger` se corta en "99+". Como la hoja del teléfono se monta en `body`, `app/campus.css` deriva `--tone-wash`, `--tone-wash-strong` y `--tone-ink` también dentro de `.sheet-content`.

**Movimiento.** Las pilas entran desde `scale(0.96)` con opacidad y salen igual en 160ms; las que quedan ocupan su lugar con resorte 340/28 (`SPRING_LAYOUT`). Al desplegar, las hojas traseras se pliegan a `scaleY(0.2)` y se funden, la lista crece por `grid-template-rows` en 360ms y las filas bajan 8px escalonadas cada 30ms hasta 90ms. El indicador del conmutador se desliza con `layoutId` y el mismo resorte. En escritorio la columna se abre con `grid-template-columns` en 380ms y la hoja entra con `@starting-style` desde 24px a la derecha y opacidad 0 (opacidad 200ms, desplazamiento 380ms); al cerrar se funde en 120ms. En el teléfono la capa entra desde `translate: 100% 0` en 360ms y sale con resorte 380/38. El último mensaje aparece 10px más abajo desde `scale(0.98)`. Todo usa `--ease-spring` y `--ease-out-quint`.

**Carga.** `CommunicationsSkeleton`, `PendingBandSkeleton`, `ConversationListSkeleton` y `ConversationSkeleton` repiten la geometría de la banda, el directorio y la conversación; el esqueleto de la campana conserva vacía la columna del punto.

## Movimiento y carga

El movimiento explica continuidad, nunca decora. Todo vive en `app/globals.css` (transiciones de vista y fotogramas) y `app/campus-base.css` (material de los esqueletos).

- Pointer and touch navigation fade the old view in 80ms and bring the new one into place in 150ms. Classroom tabs follow the direction of travel. Keep keyboard and reduced motion navigation immediate.
- Carry the course code from the cover to the classroom breadcrumb and back through a shared view transition.
- **Esqueletos.** Muestran todo lo que ya se conoce (copia fija, nombre, código y tono del ramo, cuenta, vista del calendario) y dibujan huesos sólo para lo que falta. El hueso es tinta al 7.5% (5% en el apagado), por lo que funciona sobre hoja, escritorio o tinte de sección; `.sk-line` ocupa exactamente el alto de línea del texto que reemplaza. Aparece tras 140ms para que una carga rápida no destelle, y un único brillo diagonal recorre la página a velocidad constante (`lib/skeleton-wave.ts`).
- Deferred content replaces its skeleton in place. Resolved lists use the 150ms reveal and skip it after keyboard input.
- **Superposiciones.** El menú de cuenta baja 6px desde `scale(0.97)` y los diálogos de escritorio suben 8px desde `scale(0.97)`, ambos con `@starting-style` y sólo con puntero. El panel de la campana baja 6px desde `scale(0.98)` con resorte 340/28 en cada apertura, y el contador de la cabecera crece desde `scale(0.86)` cuando cambia.
- **Avisos y mensajes.** La columna de conversación entra con `@starting-style`: 24px y opacidad en escritorio, 100% desde la derecha en el teléfono. Pilas e indicador del conmutador usan el resorte 340/28. El detalle está en Components.
- **Primer cuadro en el teléfono.** La barra inferior viaja siempre en el HTML del servidor y el ancho decide qué cromo se pinta; bajo 768px el shell llega móvil desde el primer cuadro y la hidratación no reordena nada.
- **Movimiento reducido.** Huesos estáticos sin brillo, sin transiciones de vista y sin resolución animada.

## Do's and Don'ts

### Do:

- **Do** declarar tokens nuevos en el bloque `:root:has(.app-shell, .policy-page, .public-page)` de `app/globals.css` para que campus, páginas públicas y elementos montados en `body` los hereden.
- **Do** pasar el color de sección como `--course-tone` y consumir sólo `--tone-wash`, `--tone-wash-strong`, `--tone-ink` o el tono puro.
- **Do** elevar con `--shadow-1` y quitar el borde a toda superficie nueva; usar `--shadow-2` sólo para lo que flota.
- **Do** usar cifras tabulares para datos y proporcionales para códigos y secciones.
- **Do** mantener 44px de área táctil con puntero grueso y la navegación inferior móvil de 58px más área segura.
- **Do** respetar el movimiento reducido: el campus fija transiciones, animaciones y desplazamiento automático a 0ms y los componentes React animados usan `useReducedMotion()`.
- **Do** conservar el descargo de independencia en el pie y los distintivos de tiendas sin enlace.

### Don't:

- **Don't** aplicar este sistema a la pantalla de acceso ni a selectores raíz fuera de ese bloque; el login mantiene Merriweather, Manrope y su composición.
- **Don't** usar azul UBB como color de sección ni como decoración.
- **Don't** dibujar líneas divisorias entre cabecera, riel, pie o filas.
- **Don't** poner rótulos pequeños en mayúsculas, píldoras de etiqueta ni textos sobre los títulos.
- **Don't** usar `transition: all`, gradientes de texto, resplandores saturados ni emojis como iconos; los iconos son de `@phosphor-icons/react`.
- Keep content still on hover. A small shift of a directional icon can clarify a destination.
- **Don't** afirmar conformidad WCAG por estas capturas o comprobaciones automáticas; la auditoría integral sigue pendiente.

### Pendientes conocidos

- En Administrar ramos, la marca de color de la lista puede no coincidir con el tono del portal, porque el portal deriva el tono de una plantilla o de un hash. Está registrado como tarea de datos aparte.
- El marcador del día de hoy en el calendario y el indicador de no leído usan azul a propósito: son estado bajo la Regla del Azul que Actúa. El no leído es un punto de 9px en la columna inicial de la campana y del directorio de conversaciones, más peso 650 en el título; un aviso no leído vive en la banda "Sin leer" y no en el historial. El contador de la cabecera usa `danger`.
