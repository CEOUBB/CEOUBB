---
name: CEOUBB Design System
description: CEOUBB campus printed on warm paper, with a cream navigation rail, blue ink, Merriweather titles, Manrope controls and one vermilion accent for what is urgent.
colors:
  primary: "oklch(0.47 0.17 257)"
  primary-active: "oklch(0.39 0.15 258)"
  primary-wash: "oklch(0.47 0.17 257 / 0.08)"
  primary-tint: "oklch(0.47 0.17 257 / 0.14)"
  canvas-soft: "oklch(0.978 0.011 82)"
  navigation: "oklch(0.937 0.051 80)"
  navigation-text: "oklch(0.36 0.06 260)"
  navigation-muted: "oklch(0.42 0.05 260)"
  surface: "oklch(0.996 0.003 85)"
  ink: "oklch(0.24 0.075 260)"
  ink-secondary: "oklch(0.38 0.05 260)"
  ink-muted: "oklch(0.46 0.038 261)"
  ink-faint: "oklch(0.495 0.033 262)"
  hairline: "oklch(0.35 0.06 75 / 0.13)"
  control-border: "oklch(0.6 0.035 75)"
  fill-quiet: "oklch(0.35 0.06 80 / 0.07)"
  fill-quiet-strong: "oklch(0.35 0.06 80 / 0.125)"
  danger: "oklch(0.52 0.19 32)"
  danger-wash: "oklch(0.52 0.19 32 / 0.09)"
  signal: "oklch(0.67 0.21 40)"
  state-ok: "oklch(0.42 0.11 155)"
  state-pending: "oklch(0.47 0.11 65)"
  tone-sky: "#38bdf8"
  tone-emerald: "#10b981"
  tone-gold: "#f59e0b"
  tone-red: "#e31b23"
  tone-teal: "#0d9488"
  tone-purple: "#8b5cf6"
typography:
  display:
    fontFamily: "Merriweather, Georgia, serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  page-title:
    fontFamily: "Merriweather, Georgia, serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  section-title:
    fontFamily: "Merriweather, Georgia, serif"
    fontSize: "1.3125rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  card-title:
    fontFamily: "Merriweather, Georgia, serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  item-title:
    fontFamily: "Manrope, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Manrope, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Manrope, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
  metadata:
    fontFamily: "Manrope, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  caption:
    fontFamily: "Manrope, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  xs: "5px"
  sm: "7px"
  md: "9px"
  lg: "12px"
  xl: "14px"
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
    backgroundColor: "{colors.canvas-soft}"
    textColor: "{colors.ink}"
  sheet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  course-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "8px"
  classroom-top:
    rounded: "{rounded.xl}"
  course-tabs:
    textColor: "{colors.ink-secondary}"
  agenda-sheet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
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

**Creative North Star: "Lámina"**

The campus is printed with the same materials as the entry screen: warm paper, blue ink, a vermilion sun and an engraving of the Biobío. The entry keeps its own composition; everything behind it shares its paper, its ink and its letters.

The interface stays a working tool. Titles are Merriweather. Everything that is read, typed or pressed is Manrope. The engraving appears in three places only: the entry, the foot of the navigation rail and the course covers. Tables, forms, the calendar and the gradebook carry no illustration.

**One rule for every screen:** one main thing per screen, one line per item, detail when the item is opened. A fact is written once. If the title, the rail or the header already says it, the content does not repeat it.

**Scope and source:** `app/globals.css` declares the tokens in `:root:has(.app-shell, .policy-page, .public-page)`, so the campus, the public help and policy pages, the 404 page and the system error share the system, and dialogs mounted in `body` inherit it. `app/campus.css` composes the campus, `app/campus-base.css` holds the component base that consumes the tokens and `app/mobile-shell.css` the phone shell. `app/layout.tsx` loads Manrope and Merriweather 700.

**Key Characteristics:**

- Warm paper (`canvas-soft`) with borderless sheets (`surface`) lifted by a warm layered shadow.
- A cream rail whose active destination is a paper divider that joins the workspace.
- Section colors connect covers, rail marks, classroom headers and calendar events.
- Blue acts. Vermilion warns about time and errors. Nothing else is colored for decoration.
- Tabular figures for data and proportional figures for identifiers.

## Colors

Warm neutrals, one blue to act, one vermilion to warn and a bounded set of section tones that belong to the data.

### Primary

- **Blue** (`primary`): main buttons, action links, focus, caret and native controls through `accent-color`. `primary-active` darkens the hover.
- **Blue wash** (`primary-wash`, `primary-tint`): light selection in lists such as the chosen calendar day or the open conversation.

### Signal

- **Vermilion** (`signal`): the notification counter, with `ink` text on top. It is the sun of the entry engraving. Never use it as text on paper.
- **Vermilion ink** (`danger`): the text version. Urgent dates, destructive actions and error messages.

### Secondary

- **Tonos de sección** (`tone-sky`, `tone-emerald`, `tone-gold`, `tone-red`, `tone-teal`, `tone-purple`): el color académico que el docente elige para la sección. Llega como `--course-tone` en línea y se deriva en tres mezclas OKLCH: `--tone-wash` (15% con blanco) para pestaña, portada y cabecera de aula; `--tone-wash-strong` (26%); `--tone-ink` (52% con tinta casi negra) para texto e iconos sobre el tinte. El indicador de pestaña activa del aula y la marca del riel usan el tono puro.

### Neutral

- The workspace and the toolbar share `canvas-soft`, so the toolbar has no edge. The rail uses `navigation` with its own ink tokens.
- **Hoja** (`surface`): fichas, paneles, listas, diálogos, campos y la tira de pestañas del aula.
- **Tinta** (`ink`, `ink-secondary`, `ink-muted`, `ink-faint`): título y cuerpo, texto secundario, metadatos, separadores tipográficos y marcadores de posición.
- **Rellenos tranquilos** (`fill-quiet`, `fill-quiet-strong`): buscador de cabecera, filtro de cursos, botones discretos, hover de filas y fondo del conmutador de vista.
- **Línea fina** (`hairline`): sombra de 0.5px bajo la cabecera y sobre la navegación inferior; anillo de 0.5px dentro de las sombras de hoja. `control-border` delimita campos nativos.
- **Estado escrito** (`state-ok`, `state-pending`): verde y ámbar oscuros, sólo como color de texto o de icono, nunca como fondo. `state-ok` marca lo correcto, abierto o al día (el icono de "Todo al día"); `state-pending` marca lo pendiente ("Por responder" en el directorio del docente, el contador de caracteres del compositor). Viven como `--state-ok` y `--state-pending` en el bloque de tokens de `app/globals.css`; dentro de ese bloque los alias heredados `--academic-emerald-deep`, `--shield-red` y `--shield-red-deep` apuntan a `--state-ok` y `--danger`, de modo que ningún componente del campus conserve verdes o rojos propios. Los avisos en línea (falta configurar algo, ramo archivado) son relleno tranquilo con el icono en `state-pending`, sin borde ni fondo ámbar.

### Named Rules

**La Regla del Azul que Actúa.** El azul aparece sólo donde hay una acción o un estado: botón, enlace, foco, selección, día de hoy, no leído. Si un elemento azul no se puede pulsar ni comunica estado, es un error.

Keep each section tone consistent across the rail, cover, classroom, calendar and publications.

## Typography

**Display Font:** Merriweather 700 through `--font-display`. It is used by `h1`, `h2`, course names on covers and the brand.
**Body Font:** Manrope through `--font-core`, for everything else, including small `h2` headings inside dense panels such as the calendar side column.

Only weight 700 of Merriweather is loaded. Do not set another weight on a serif title. Never use the serif below 16px, in tables, in controls or for counters.

### Hierarchy

The scale lives in `app/globals.css` as `rem` tokens, so the reader's browser font size applies. Use a token, never a loose value.

- **Display** (`--type-display`, 36px) for the course name in the classroom header.
- **Page title** (`--type-title`, 30px) for view titles.
- **Section title** (`--type-section`, 21px) for blocks of a view and sections of a course page.
- **Card title** (`--type-heading`, 18px) for the course name on its card.
- **Item title** (`--type-body`, 16px) for one line of content: a material, a deadline, a person.
- **Body** (`--type-text`, 15px) for navigation, tabs, links and explanations, 72ch at most.
- **Interface** (`--type-ui`, 14px) for buttons, forms and the second line of a row.
- **Caption** (`--type-caption`, 13px) for dates and notes. Nothing new goes below it.

Headings use `text-wrap: balance` and paragraphs `text-wrap: pretty`. Fields are 16px on the phone, so iOS does not zoom the page.

### Named Rules

**La Regla de las Dos Cifras.** Fechas, notas, contadores, horas y tablas usan `--num` (`lining-nums tabular-nums`) o `.num`. Los identificadores (código de asignatura, número de sección, período en el encabezado, campos de fecha) usan `lining-nums proportional-nums`: se leen como nombres, no como columnas.

**La Regla de la Fecha de Calendario.** Las únicas mayúsculas del campus son las abreviaturas de día y mes que forman una fecha: en el calendario, la cabecera de días de la cuadrícula horaria, el encabezado de días del mes, la tira semanal del teléfono y las hojas de fecha de la agenda (11px, peso 600, tracking 0.04em; 10px con tracking 0.02em en la semana compacta del teléfono). El mes mínimo usa iniciales de una letra (L, M, X, J, V, S, D) a 11px sin tracking. Siempre acompañan a un número de día; son el formato de una hoja de calendario, no rótulos sobre títulos.

**La Regla de la Escala Local del Calendario.** El calendario usa tamaños fuera de la jerarquía del campus y los mantiene dentro de `.planner`: 11px para zona horaria, horas del canal, abreviaturas, "más" y título mínimo de bloque; 10px para la píldora de la hora actual y, en la semana compacta del teléfono, para zona, horas y abreviaturas; 11.5, 12.5 y 13.5px para chips, detalles de bloque y controles; el título del rango a 19px peso 650 con tracking -0.018em en escritorio y 21px peso 700 en el teléfono; cifras de fecha de 22px (agenda), 19px (cabecera de la cuadrícula y agenda del teléfono), 17px (tira semanal), 15px (semana y mes del teléfono), 13px (mes) y 12.5px (mes mínimo). Es una excepción local registrada, no una ampliación de la escala: no extender estos valores a otras superficies.

## Layout

The desktop toolbar is 64px high plus safe area. The rail scales between 232px and 276px. The workspace has a maximum width of 1360px.

One main thing per screen, one line per item, detail on open. Never repeat on a screen what its header or its active tab already says.

The dashboard is a single column: upcoming work first, then the courses. The date sits at the left of the toolbar on that view only. There is no greeting.

The classroom is a single column as well. It has no side column: the meeting link is a button beside the tabs, the course code is copied from Participantes, and the period and teacher appear once, in the header.

Below 901px the rail becomes an overlay. At widths up to 767px the bottom navigation reserves 58px plus the safe area.

The planner manages its own scroll area and collapses the calendar sidebar when its container is narrower than 880px.

## Elevation & Depth

Depth comes from the difference between paper and sheet plus a warm layered shadow. Shadows are brown (hue 70), never gray or blue. Popovers, the command palette and dialogs rise to `--shadow-2`.

### Shadow Vocabulary

- **Sheet** (`--shadow-1`): panels, lists, tables and cards.
- **Lifted sheet** (`--shadow-lift`): hover of cards and secondary buttons.
- **Floating** (`--shadow-2`): popovers, palette, dialogs and the overlay rail.
- **Control** (`--shadow-control`): secondary button and the chosen option of a switch.
- **Foco de campo** (`--shadow-focus`): halo azul de campos enfocados junto con el borde azul.
- **Anillo de foco** (`--focus-outline`, 2px sólido en `primary`): foco de teclado de botones, enlaces y resúmenes plegables. Dentro de carriles con desplazamiento, como las pestañas del aula, el anillo se dibuja hacia adentro con radio `md` para que el recorte no lo corte.

### Named Rules

**La Regla de la Hoja sin Borde.** Una superficie elevada nunca lleva borde visible; su límite es el anillo de 0.5px de la sombra. Los únicos bordes son los de campos nativos (incluida la línea inferior de 1.5px del título en la creación rápida), el borde tonal de 1px de los bloques del calendario y de su copia al moverlos, el anillo de 1.5px del marcador de bloque hecho y el borde izquierdo de 1px en línea fina de cada columna de día de la cuadrícula horaria. La retícula del mes y las líneas de hora se dibujan con sombras interiores y gradientes, no con bordes.

**La Regla sin Divisores.** Ni cabecera, ni riel, ni pie, ni filas de lista usan líneas divisorias; la separación se logra con espacio, con la diferencia entre escritorio y hoja o con la sombra de 0.5px de la cabecera.

## Shapes

Use the shared radius scale for details, quiet actions, controls, sheets and large surfaces.

The active classroom tab uses a blue underline that widens from its centre.

## Components

### Buttons

- **Shape** uses the medium radius with a minimum height of 40px and 44px for touch.
- **Primary:** azul UBB con texto blanco, padding horizontal de 18px, sombra corta azulada e inserto de luz de 0.5px; hover a `primary-active`.
- **One primary per view.** Fill only the action the person came to do. Repeated row actions, header shortcuts and the second action of a pair use `secondary-button`. In the classroom "Nuevo aviso" is filled on Portada, "Listo" while the page is being edited, and "Entrar a la clase" only for students on Portada.
- **Secondary:** hoja blanca con sombra de control; en hover sube a hoja levantada sin cambiar de color.
- **Quiet:** relleno tranquilo con texto secundario y radio de 7px para paginación, filtros y acciones de contenido; la acción de eliminar es transparente en `danger` y se separa 24px de las demás.
- **Press:** every control settles to `scale: 0.97` in 100ms and returns in 140ms with `--ease-out-quint`; disabled controls sit at 0.45 opacity. One rule in the Movimiento section of `app/campus.css` owns the press and its transitions. Rows, tabs, menu items and calendar cells set `--press-scale: 1` and answer with their background.

### Cards / Containers

- **Corner style** uses the large radius.
- **Background:** hoja sobre papel.
- **Shadow Strategy:** hoja; flotante para lo que se superpone (ver Elevation & Depth).
- **Border:** ninguno.
- **Internal Padding:** 20 a 22px en publicaciones, 18px en la próxima evaluación, 28px en estados vacíos del aula.

### Inputs / Fields

- **Style** uses a white background, a native field stroke in `control-border` and the medium radius.
- **Focus:** borde azul y halo de 4px; los controles enfocados no animan. El filtro de cursos y el buscador de cabecera son rellenos tranquilos sin borde que pasan a hoja con halo al enfocarse.

### Navigation

- The cream rail uses ink labels. The active destination is a paper tab that reaches the right edge of the rail and joins the workspace with two concave corners of 12px. The foot of the rail holds help, the independence note and the araucaria engraving, which hides on windows shorter than 760px. Keep course links available on the dashboard and in other views. Show the section color and name. Include the code and section for repeated names.
- The toolbar sits on the paper and contains search, notifications and the account menu. It never repeats the title of the view. The full site footer appears in Configuración and in the public pages, not under work screens.
- The phone bar uses the rail cream and reserves the bottom safe area. The current destination sits on a paper tab with a filled icon.

### Course Card (signature)

Each course has a single focusable card with a print on top, then the name, the code with its section, and one line for new publications only when there are any. Fit as many columns as the available width allows; on the phone the print moves to the left of the text. Reveal the course filter on demand. Archived courses open from the link beside the heading.

**The course print.** A single grayscale engraving, `public/brand/campus/biobio-gris.webp`, serves every course of the university. `courseCover(code)` in `lib/courses.ts` chooses one of the framings in `COVER_FRAMES` and two blend layers in `app/campus.css` print it with the ink of the course tone. A new course needs no image and no assignment. The tone chosen by the teacher in Administrar ramos comes first, then the template of the subject, then the tone derived from the code. Always keep the name and the code as text, because framings and tones repeat.

### Classroom (signature)

The header uses the ink and the print of the course card. It holds the way back, the name, one identity line and the teacher's actions. Tabs are text without icons. A hidden section keeps its state inside its own row, under the title, so the hover background covers both.

The latest announcement takes one line. Below it, each section of the page is a heading that opens. The first visit opens the current unit only, chosen by `currentSectionId` in `lib/course-page.ts`; later visits in the same tab session keep what the reader opened. An item takes one line and its icon tells its type. A second note appears only when the item is due within seven days. The search field appears from ten materials.

### Administrar ramos

Align the section picker with the top of the course editor. Group the code, section and period under the course name. Place the classroom shortcut beside the name. Keep the selected tab visible above its fields. "Crear ramo" replaces the editor while its form is open: one form on screen at a time. On phones, scroll the section picker horizontally and stack form fields.

### Folds

**Selection bar.** Selecting participants raises a bar with the count and four actions. With a mouse it rests as icons and opens its labels in 220ms on hover or focus. On phones it spans the width with the count above and every label visible, so one tap acts.

Use `components/Fold.tsx` for setup that a person touches a few times per term: grade weights, record closing, new quiz, participant import, resource authoring. The fold is one sheet with a title, an optional short hint and a caret. It stays closed when the screen already has content and opens by itself only when there is nothing else to do. Never hide the main task of the screen in a fold.

The gradebook has one scroll container for both axes, `.grades-matrix`. Its header and the student column are sticky inside it, so a grade never separates from its evaluation or its student. Never nest a second scroller in the rows.

### Notas, corrección y publicación

- **Gradebook.** The matrix comes first. Search and filters appear above ten students, pagination only with more than one page, and the history button of a cell shows on hover, focus and touch.
- **Cierre de actas.** One sentence says how many students are left to close; the table holds the rest. No indicator tiles.
- **Notas del estudiante.** One row per assessment: name, one line of weight, date and state, and the grade. The simulation and the receipt open with the row. The integrity code of a submission lives inside the receipt.
- **Corrección.** Queue, document and grade on three sheets. The bar sits on the paper with the name of the view, the course and one progress figure. State each fact once.
- **Publicación.** The title is written in Merriweather straight on the paper, without a field frame. The editor toolbar scrolls in one row on the phone. Alert options carry a label only, and the body shows no word count.

### Configuración y administración

Each panel is a sheet with a title and, at most, one short note. "Avisos" lists only the channels that are really sent. The session list ends with a single "Cerrar todas las sesiones". Accounts show the role inside the select that changes it, never as a second column. An archived period only says "Archivado".

### Agenda

Show up to three upcoming dates as rows of one sheet: day, title with its course, and the time left. Only the time left takes the urgent ink, and only when the date is near. The whole row opens the course. Link to the calendar when there are more dates. Use Santiago time. Combine a dated assessment and its published deadline only when section, title and day match. A date alone does not imply that a submission is missing.

### Páginas públicas y estados del sistema

Ayuda, contacto, preguntas frecuentes y políticas son documentos de lectura: cabecera con la marca y "Volver al portal" como botón secundario, y una hoja de 48 por 56px de padding con títulos de 34px, párrafos de 16px con interlineado 1.65 y medida de 68ch. El índice de cláusulas es una rejilla tranquila sobre el escritorio con destinos de 32px. La página 404 y el error del sistema usan la misma hoja: título de 30px, una explicación breve y dos acciones, la principal en azul.

### Vocabulario y texto

| Concepto                          | Término en pantalla               |
| :-------------------------------- | :-------------------------------- |
| Asignatura en la que se participa | Ramo ("Mis ramos", nunca "curso") |
| Pantalla inicial                  | Inicio                            |
| Persona que enseña                | Docente                           |
| Nivel de acceso de una cuenta     | Rol                               |
| Tono de un ramo                   | Color                             |

Join facts with a comma, a preposition or a line of their own, never with a middle dot. A button names what it saves: "Guardar datos", "Guardar evaluaciones". A tab already names its content, so its heading is `sr-only` when it would repeat the label.

### Estado en la dirección

Tabs and filters live in the URL, so a reload, a shared link or the back button lands on the same view: `tab` in the classroom and in "Administrar ramos", `modo` in the calendar and `filtro` in "Avisos y mensajes" and Participantes. The default value leaves no parameter, and changing screen or course clears them.

### Estados como texto

Rol, estado de período, estado de corrección, tipo de recurso, tramo de beneficio y suma de ponderaciones se escriben como texto de 13px: neutro para lo descriptivo, verde (`state-ok`) para lo correcto, abierto o al día, ámbar (`state-pending`) para lo pendiente, como "Por responder", y `danger` para lo vencido. No se dibujan como píldoras. Las acciones de contenido ("Modificar", "Eliminar") quedan visibles en cada publicación; "Eliminar" se separa 24px, va en `danger` y siempre pide confirmación en línea.

### Calendar

**Agenda y línea de tiempo.** La cabecera de página lleva "Calendario" y "Nuevo bloque". Debajo, una barra de una sola línea: "Hoy", flechas de período, el título del rango (que abre el selector de fecha) y el conmutador de vista. A la izquierda, una columna de 272px sobre el escritorio, como el riel, con el mes mínimo, "Lo que viene" y "Ramos"; a la derecha, la hoja de la vista. "Lo que viene" lista las evaluaciones y entregas de los próximos 28 días (máximo 8) sobre la misma columna: marca de separador, título en una línea y, debajo, ramo y cuenta regresiva en `danger` si es hoy o pronto y la acción "Planificar estudio", que en escritorio aparece al pasar o enfocar la fila. "Ramos" filtra por sección en filas de 34px; un ramo oculto pasa a tinta tenue y su marca queda como contorno de 1.5px en su tono. La columna se pliega a mano, la elección se guarda en el dispositivo y desaparece sola cuando el contenedor `planner` mide menos de 880px.

**Vistas.** Día, semana, mes y una agenda continua de cuatro semanas; la vista elegida se guarda en el dispositivo y en la dirección (`modo`), que manda al abrir un enlace. El conmutador es un relleno tranquilo fuerte con la opción elegida como hoja de control.

**Cuadrícula horaria.** De 08:00 a 21:00, filas de 48px y canal de horas de 58px. Las horas y las medias horas, más tenues, se dibujan con gradientes en `--planner-line` (tinta al 7.5%). La cabecera de días y la franja de entregas quedan fijas dentro del desplazamiento: evaluaciones y entregas son chips de 24px en `--tone-wash` (`--tone-wash-strong` para evaluaciones), nunca bloques entre las horas, y la franja se pliega. Hoy lleva su número en un círculo azul de 34px y un velo azul tenue en la columna; los fines de semana, un gris aún más tenue. La hora actual es una línea `danger` de 2px con un punto de 10px, por debajo de los bloques, y una píldora `danger` con la hora en el canal. La parte transcurrida de hoy queda bajo un velo del escritorio al 60%. Una hora libre muestra velo azul y un signo más al pasar o enfocar.

**Bloques.** Superficie tonal plana: `--course-tone` al 13% con blanco, borde de 1px al 26% y radio `sm`, sin franja lateral, sombra ni pulso. El bloque en curso sube al 20% con borde al 44%. Un marcador circular de 14px (18px con puntero grueso) con anillo de 1.5px marca el bloque como hecho, que baja a opacidad 0.55 con el título tachado. El contenido responde a consultas de contenedor por alto (una sola línea bajo 34px, título en dos líneas desde 44px, segundo detalle desde 72px, cuatro líneas desde 96px) y por ancho (sin hora de término bajo 86px, sin eliminar bajo 72px, sin hora ni detalle bajo 52px, sin marcador y con título de 11px bajo 44px). Al crear, la vista previa es azul UBB con hoja levantada; al mover o redimensionar, una copia tonal con borde al 52% y sombra flotante, mientras el original queda a opacidad 0.35. El borde inferior redimensiona; con puntero grueso el asa mide 14px y queda siempre visible, y el área táctil de eliminar crece a 44px; eliminar siempre pide confirmación.

**Mes.** Hoja con retícula interna de línea fina hecha con sombras interiores; celdas de 118px como mínimo y fines de semana con un 40% de escritorio. El día elegido lleva `primary-wash` y un anillo interior de 1.5px de `primary` al 55%; el número de hoy es un círculo azul de 26px. Evaluaciones y entregas son filas de 20px en `--tone-wash`; los bloques, un punto de 6px en su tono. Bajo el mes, la lista del día elegido.

**Agenda.** Una sola hoja con los días de cuatro semanas: hoja de fecha de 52px con la abreviatura en mayúsculas y el número de 22px, en azul si es hoy; un día sin actividad se escribe en tinta tenue.

**Popovers.** Creación rápida (344px), detalle académico (328px), selector de fecha (300px) y atajos (288px) usan la capa superior nativa: hoja con radio `lg` y sombra flotante, sin fondo que bloquee. La creación rápida abre junto al rango elegido; el detalle académico ofrece "Ir al aula" y "Planificar estudio".

**Teléfono.** Hasta 767px el `h1` queda oculto a la vista; el título del rango pasa a barra de aplicación (18px, peso 700) al frente de la barra y el conmutador ocupa su propia fila. "Nuevo bloque" se convierte en un botón flotante de 56px con radio `xl` y sombra azulada sobre la navegación inferior. La vista de día suma una tira semanal (abreviatura de 11px, número de 17px en círculo de 38px y puntos de 5px por ramo; el día elegido en `primary-tint`, hoy en azul pleno) y oculta la cabecera de la cuadrícula, porque la tira ya nombra el día. Las filas miden 54px y el canal 46px; la semana compacta baja el canal a 38px, usa 10px en zona, horas y abreviaturas y reduce los chips al icono. En el mes las celdas miden 54px, los eventos pasan a puntos de 5px y la selección pasa al número. Los popovers se vuelven hojas inferiores a todo el ancho, de 88dvh como máximo, con radio `xl` arriba, agarradera de 36 por 4px y fondo oscurecido al 32%; sus acciones crecen a 44px. Crear un bloque abre directamente el diálogo completo.

**Controles.** `--planner-control` mide 36px con puntero fino y 44px con puntero grueso (Hoy, flechas, rango y conmutador); los días del mes mínimo pasan de 32 a 40px.

**Motion.** Only where it explains a change. The view switch indicator slides with the 340/28 spring. A new period enters 30px from the side of travel in 150ms while the hour rail stays still. A horizontal swipe follows the finger and settles in 220ms. Blocks enter from `scale(0.96)` in 180ms and leave in 120ms; the done mark appears with the 620/26 spring. Popovers grow from the block or button that opened them, and dialogs and phone sheets follow the overlay timings in Movimiento y carga. The controls of a dialog close it first and the state changes once the exit has finished.

**Carga.** `CalendarSkeleton` monta la cabecera, la barra, el mes mínimo y la lista de ramos reales en la vista y el panel guardados en el dispositivo; sólo "Lo que viene" y los bloques son huesos.

### Avisos y mensajes

**Estructura.** Cabecera de página sin resumen y, si hay pendientes, "Marcar todo como leído" como botón secundario de 36px. Debajo, dos bloques separados 36px (32px en el teléfono): "Sin leer" y "Historial", en `section-title`; la cuenta de "Sin leer" va a 15px peso 600 en tinta tenue y en cifras tabulares.

**Banda sin leer.** Cada sección con novedades es un separador apilado: hoja blanca con la esquina superior izquierda recta, sombra de separador y la pestaña de 24px con el código. La cabecera de 50px en `--tone-wash` lleva el nombre (15px, 650, una línea), "N nuevos" (13px, 550) y la acción de marcar la sección como leída (36px; 44px con puntero grueso), todo en `--tone-ink`. Las filas miden 60px (68px en el teléfono): marca, título de 15px peso 600 y detalle de 13px a dos líneas como máximo, y la hora de 12.5px a la derecha. Se ve la primera novedad; detrás asoman una hoja de 7px con sangría de 16px (escritorio al 45%) y, con dos o más ocultas, otra de 6px con sangría de 32px (escritorio al 80%). "Ver N más" despliega hasta cuatro y el resto se cuenta en una línea de 12.5px. Las pilas forman una rejilla `auto-fill` de 300px como mínimo con 46px entre filas, para la pestaña, y 20px entre columnas; una columna en el teléfono. Sin pendientes, una hoja "Todo al día" con el icono en `state-ok`.

**Historial.** Un conmutador "Todo", "Avisos", "Mensajes" en relleno tranquilo fuerte de 36px (40px y a todo el ancho en el teléfono) con la opción elegida como hoja de control. "Todo" y "Avisos" listan sólo lo ya leído: lo nuevo vive en la banda. Van en una sola hoja agrupados por día, con rótulos de 12.5px peso 600 en tinta tenue ("Hoy", "Ayer" o el día con fecha larga) que quedan fijos bajo la cabecera al desplazar. "Mensajes" es el directorio: buscador de 40px en relleno tranquilo y la lista completa de conversaciones. Las filas miden 64px (68px en el teléfono): marca de 36px, título de 15px peso 500, vista previa de 14px y metadatos de 13px, con la hora relativa a la derecha ("Ahora", "Hace N min", la hora, "Ayer", el día de la semana o la fecha corta). Una conversación sin leer sube el título a 650 y la vista previa a tinta plena; la abierta lleva `primary-wash`. La marca va en `--tone-wash` con su contenido en `--tone-ink`: un cuadrado `md` con el icono del tipo de publicación para los avisos y un círculo con las iniciales para las conversaciones.

**La Regla del Punto Donde Cabe.** La columna inicial de 10px con el punto azul de 9px existe sólo donde una fila puede estar sin leer: el directorio de conversaciones y la campana. Las filas del historial de avisos, que siempre están leídas, no reservan esa columna. El punto lleva nombre accesible ("Sin leer", "No leído").

**Conversación.** Desde 768px la rejilla abre una segunda columna de `clamp(340px, 38%, 440px)` a 24px del historial: una hoja fija bajo la cabecera, con radio `xl`, sombra de hoja levantada y alto `min(100dvh - cabecera - 48px, 900px)`. Su cabecera de 68px va en `--tone-wash`: marca de 38px sobre blanco, título de 16px peso 650 y contexto de 12.5px, en `--tone-ink`. El historial es escritorio (`--paper`), y sobre él las entrantes son hojas blancas con sombra de burbuja y las propias, azul UBB con texto blanco y selección invertida; texto de 15px con interlineado 1.45. Los mensajes del mismo autor con menos de 10 minutos entre sí forman una tanda (82% de ancho, 86% en el teléfono; 3px entre burbujas y 14px entre tandas), y la tanda ajena lleva el nombre del autor a 12px peso 600. Cada día abre con un separador fijo centrado (12px, 600, sobre una píldora del color del escritorio) y "Mensajes nuevos" (12px, 650, azul) precede al primer mensaje ajeno sin leer. Bajo cada tanda, la hora del último mensaje a 11.5px, con ", enviado" en la última propia ya entregada; mientras se envía, la burbuja baja a opacidad 0.62 con "Enviando…". Un círculo de 36px con hoja levantada baja al último mensaje.

**Compositor.** Campo nativo con borde de 1px en `control-border`, radio `xl`, 15px (16px en el teléfono para que el sistema no amplíe) que crece con `field-sizing: content` de 42 a 168px; sin ese soporte, `@supports not (field-sizing: content)` lo fija en 86px. Enviar es un círculo azul de 42px que, desactivado, pasa a relleno tranquilo fuerte. Con puntero fino Enter envía y Mayús + Enter agrega una línea, y sólo entonces se muestra esa pista; con puntero grueso Enter siempre agrega una línea. Los errores van en `danger-wash` con icono `danger`.

**Teléfono.** Bajo 768px la conversación es una capa a pantalla completa sin radio ni sombra: la cabecera suma el área segura, "Volver" de 44px reemplaza a cerrar y el compositor descuenta el área segura inferior. Mientras está abierta, el documento no se desplaza y la cabecera y la navegación inferior se ocultan cuando la capa termina de entrar (320ms).

**Campana.** En escritorio, un popover de 400px como máximo con radio `lg`, sombra flotante y alto `min(72vh, 580px)`; en el teléfono, una hoja inferior de vaul a todo el ancho, de 88dvh como máximo, con radio `xl` arriba, título de 19px peso 700, acciones de 44px y filas de 64px. Encabezado "Notificaciones" (16px, 650) con "Marcar todas como leídas" en azul. Las filas se agrupan en "Sin leer" y "Anteriores", o "Recientes" cuando no hay pendientes, con rótulos de 12.5px peso 600 en tinta tenue; cada fila mide 60px con la columna del punto, marca de 34px, título de 14.5px (500; 650 sin leer), detalle de 13px y hora de 12px. Cierra con "Ver todas las notificaciones" (48px, azul) sobre escritorio al 55%. El icono de la campana pasa a relleno con pendientes y el contador `danger` se corta en "99+". Como la hoja del teléfono se monta en `body`, `app/campus.css` deriva `--tone-wash`, `--tone-wash-strong` y `--tone-ink` también dentro de `.sheet-content`.

**Motion.** Course stacks enter from `scale(0.96)` and leave in 160ms; the remaining ones take their place with the 340/28 spring (`SPRING_LAYOUT`). Expanding a stack grows the list with `grid-template-rows` in 220ms and collapses it in 160ms, with no stagger. The history switch indicator slides with the same spring. On desktop the conversation column takes its place at once and the sheet enters from 24px in 240ms, then fades in 120ms on close. On phones the layer enters from the right in 320ms and leaves in 220ms with `--ease-drawer`. The last message rises 10px in 200ms.

**Carga.** `CommunicationsSkeleton`, `PendingBandSkeleton`, `ConversationListSkeleton` y `ConversationSkeleton` repiten la geometría de la banda, el directorio y la conversación; el esqueleto de la campana conserva vacía la columna del punto.

## Movimiento y carga

Motion explains continuity and confirms an action. It never decorates and never loops, except for loading. Skeleton material lives in `app/campus-base.css`, the phone navigation in `app/mobile-shell.css`, and the shared screen, press, overlay and disclosure rules in the Movimiento section at the end of `app/campus.css`. Add a component to those lists before writing a new rule.

- **Curves.** `--ease-out-quint` for everything that enters, leaves or answers; `--ease-drawer` for sheets and full screen layers; `--ease-spring` for confirmation icons and view arrivals. Never use an accelerating curve.
- **Durations.** Press 100ms down and 140ms back. Overlays 180ms in and 110ms out. Disclosures 220ms open and 160ms closed. Phone sheets 360ms in and 220ms out. An exit is always shorter than its entry.
- **Properties.** Transform, opacity and colour. Height is animated only in disclosures, through `::details-content` or `block-size` with `interpolate-size`; browsers without support change at once.
- **Navigation.** The control that was touched takes its active state in the same frame, before the view is ready. The new view replaces the old one and rises 8px in 150ms, on a single element. Tab indicators widen from the centre in 150ms; the phone navigation slides one pill between destinations in 220ms. Never use browser view transitions between screens: photographing the page freezes modest phones and swallows the next tap.
- **Scrollbar.** The campus reserves its gutter and stays one pixel taller than the viewport, so screens keep one width and WebKit survives a transition from a short screen to a tall one. Overlays never turn `body` into a scroll container, which would detach the sticky header.
- **Folds and course sections.** Content opens and closes in step with its caret and reverses from its current height when interrupted. A closed section stays mounted and `inert`.
- **Overlays.** Menus, popovers and dialogs scale from 0.97 out of the control that opened them. On phones they become sheets that rise from the bottom edge and can be dragged closed. When React owns the open state, wait for the exit with `afterExit` from `lib/view-transition.ts` before unmounting.
- **Confirmation.** The icon settles once, in 260ms, when a submission is received, a review is saved, nothing is left unread or the unread counter changes. New panels and rows rise 4px in 160ms. Nothing replays on return or while typing.
- **Esqueletos.** Muestran todo lo que ya se conoce (copia fija, nombre, código y tono del ramo, cuenta, vista del calendario) y dibujan huesos sólo para lo que falta. El hueso es tinta al 7.5% (5% en el apagado), por lo que funciona sobre hoja, escritorio o tinte de sección; `.sk-line` ocupa exactamente el alto de línea del texto que reemplaza. Aparece tras 140ms, en 200ms, para que una carga rápida no destelle, y un único brillo diagonal recorre la página a velocidad constante (`lib/skeleton-wave.ts`).
- Deferred content replaces its skeleton in place. Resolved lists use the 150ms reveal and skip it after keyboard input.
- **Primer cuadro en el teléfono.** La barra inferior viaja siempre en el HTML del servidor y el ancho decide qué cromo se pinta; bajo 768px el shell llega móvil desde el primer cuadro y la hidratación no reordena nada.
- **Keyboard and reduced motion.** `html[data-input="keyboard"]` makes every transition, sheet and calendar change immediate, and `MotionGlobalConfig.skipAnimations` does the same for Motion. `prefers-reduced-motion` and `html[data-reduced-motion="true"]` have the same effect, with static skeletons and no screen entrance.

## Do's and Don'ts

### Do:

- **Do** declarar tokens nuevos en el bloque `:root:has(.app-shell, .policy-page, .public-page)` de `app/globals.css` para que campus, páginas públicas y elementos montados en `body` los hereden.
- **Do** pasar el color de sección como `--course-tone` y consumir sólo `--tone-wash`, `--tone-wash-strong`, `--tone-ink` o el tono puro.
- **Do** elevar con `--shadow-1` y quitar el borde a toda superficie nueva; usar `--shadow-2` sólo para lo que flota.
- **Do** usar cifras tabulares para datos y proporcionales para códigos y secciones.
- **Do** mantener 44px de área táctil con puntero grueso y la navegación inferior móvil de 58px más área segura.
- **Do** respetar el movimiento reducido: el campus fija transiciones, animaciones y desplazamiento automático a 0ms y los componentes React animados usan `useReducedMotion()`.
- **Do** keep the independence note in the rail and in the footer, and the store badges without links.

### Don't:

- **Don't** apply these tokens to the access screen or to root selectors outside the block. The access screen owns its composition.
- **Don't** use blue as decoration or vermilion for anything that is not urgent, unread or wrong.
- **Don't** dibujar líneas divisorias entre cabecera, riel, pie o filas. Inside this scope `--border-hairline` is transparent; only tables written in course content restore it.
- **Don't** repeat a fact on the same screen: a count in the title and again in the summary, a state as text and again as a disabled action, an email in two panels.
- **Don't** poner rótulos pequeños en mayúsculas, píldoras de etiqueta ni textos sobre los títulos.
- **Don't** separate facts with "·", number a list whose order means nothing, or add tiles of figures above the table that already holds them.
- **Don't** usar `transition: all`, gradientes de texto, resplandores saturados ni emojis como iconos; los iconos son de `@phosphor-icons/react`.
- Keep content still on hover. A small shift of a directional icon can clarify a destination.
- **Don't** afirmar conformidad WCAG por estas capturas o comprobaciones automáticas; la auditoría integral sigue pendiente.

### Pendientes conocidos

- El marcador del día de hoy en el calendario y el indicador de no leído usan azul a propósito: son estado bajo la Regla del Azul que Actúa. El no leído es un punto de 9px en la columna inicial de la campana y del directorio de conversaciones, más peso 650 en el título; un aviso no leído vive en la banda "Sin leer" y no en el historial. El contador de la cabecera usa `danger`.
