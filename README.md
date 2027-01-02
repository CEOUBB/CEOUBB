# Centro de Estudio UBB

[![CI](https://github.com/CEOUBB/CEOUBB/actions/workflows/ci.yml/badge.svg)](https://github.com/CEOUBB/CEOUBB/actions/workflows/ci.yml)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

![Araucarias y cordillera junto al nombre Centro de Estudio UBB](app/opengraph-image.jpg)

Centro de Estudio UBB (CEOUBB) es un aula virtual para estudiantes y docentes de la Universidad del Bío-Bío. Reúne en un solo lugar los materiales, las entregas, los cuestionarios, las notas y el calendario de cada sección.

Está en [ceoubb.com](https://ceoubb.com) y se entra con el correo institucional. Las [preguntas frecuentes](https://ceoubb.com/faq) explican su uso; este documento está dirigido a quien quiera leer, ejecutar o modificar el código.

> [!IMPORTANT]
> CEOUBB es un proyecto independiente. No es un servicio oficial de la Universidad del Bío-Bío, no la representa y no reemplaza sus sistemas. El nombre y el escudo de la universidad se usan solo para identificar a la comunidad a la que está dirigido.

## Qué ofrece

**A estudiantes**

- La página de cada ramo, con materiales ordenados por el equipo docente, avisos y enlaces a clases en vivo.
- Entregas individuales y en equipo, y cuestionarios.
- Notas en escala de 1,0 a 7,0, con el promedio ponderado y la nota que falta para aprobar o eximirse.
- Un calendario que junta las evaluaciones de todos los ramos con los bloques de estudio personales.

**A docentes**

- Edición de la página del ramo: secciones propias, contenido oculto o programado y papelera de 30 días.
- Editor con fórmulas matemáticas, código y archivos adjuntos.
- Libro de notas con ponderaciones, corrección de entregas e historial de cambios.
- Conexión opcional con ADECCA para estudiantes y docentes: ramos, contenidos y archivos, privados para cada cuenta. Viene apagada ([guía](docs/operations/adecca-live-connection.md)).
- Importación de respaldos de Moodle (`.mbz`), materiales de ADECCA (`.zip`, `.json`), nóminas (`.csv`) y bancos de preguntas (GIFT, CSV y QTI).
- Compatibilidad con herramientas LTI 1.3 y paquetes SCORM y xAPI.

La aplicación Android muestra el mismo portal y agrega notificaciones. Todavía no está publicada en Google Play.

## Cómo está construido

El portal usa Next.js 16, React 19 y TypeScript, y se ejecuta en Cloudflare Workers. Los datos se reparten según su uso:

| Dónde               | Qué guarda                                                                       |
| :------------------ | :------------------------------------------------------------------------------- |
| Turso (libSQL)      | Facultades, carreras, asignaturas, períodos, secciones, matrículas y sesiones    |
| Cloud Firestore     | Contenido del aula, notas, entregas, mensajes y una copia mínima de la matrícula |
| Cloudflare KV       | Archivos de los cursos y de las entregas                                         |
| Firebase Auth y FCM | Identidad con Google y notificaciones de la aplicación                           |

```mermaid
flowchart LR
    Web["Navegador"] --> Worker
    App["Aplicación Android (Capacitor)"] --> Worker
    Worker["Cloudflare Workers<br/>Next.js y operaciones del servidor"]
    Worker --> Turso[("Turso")]
    Worker --> KV[("Workers KV")]
    Worker --> Firestore[("Cloud Firestore")]
    Web -->|"tiempo real, con reglas de seguridad"| Firestore
    App -->|"tiempo real, con reglas de seguridad"| Firestore
```

Dos reglas sostienen la seguridad del sistema:

- **El rol depende del dominio del correo.** `@alumnos.ubiobio.cl` entra como estudiante y `@ubiobio.cl` como docente. Cualquier otro dominio se rechaza. La única implementación está en [`lib/access-policy.ts`](lib/access-policy.ts).
- **Cada sección está aislada.** Solo lee un ramo quien tiene una matrícula activa en él. El servidor escribe esa matrícula en Firestore y las reglas la exigen en cada lectura.

La [descripción de la arquitectura](docs/architecture/system-overview.md) y los [registros de decisiones](docs/adr/) explican el porqué de cada elección.

## Ejecutarlo en tu equipo

Necesitas Node.js 22.13 o superior y pnpm 10.

```bash
git clone https://github.com/CEOUBB/CEOUBB.git
cd CEOUBB
pnpm install
cp .env.example .env.local
pnpm run db:setup:local
pnpm run dev
```

Abre `http://localhost:3000` y usa los botones **Estudiante** o **Docente** de «Accesos rápidos de prueba». Entran con cuentas ficticias de la base local y solo existen fuera de producción.

`db:setup:local` borra `local.db` si ya existe y vuelve a crearla con datos de ejemplo. Para agregar los datos sin borrarla, usa `pnpm run db:seed:local`.

> [!NOTE]
> Las cuentas de prueba no tienen identidad en Firebase, así que avisos, notas y entregas no cargan en este modo. Para recorrer el aula completa, usa el entorno de pruebas con emuladores.

### Aula completa con emuladores

Además de lo anterior, requiere Java 21 y Chromium para Playwright:

```bash
pnpm --dir firebase/functions install --frozen-lockfile
pnpm exec playwright install chromium
pnpm qa --explore --scenario courses.student
```

El comando levanta Auth, Firestore, Storage y Functions locales con datos sintéticos, y abre un navegador con la sesión iniciada. `pnpm qa --list` muestra los demás escenarios. La [guía de pruebas](docs/testing/agent-qa.md) tiene el detalle.

### Aplicación Android

Requiere JDK 21 y el SDK de Android 36. La versión mínima compatible es Android 8.0 (API 26).

```bash
pnpm exec cap sync android
cd android
./gradlew :app:assembleDebug
```

En PowerShell, el último comando es `.\gradlew.bat :app:assembleDebug`. La aplicación abre `https://ceoubb.com`; para apuntarla a otro servidor, define `CAPACITOR_SERVER_URL` antes de `cap sync`. Las pruebas están descritas en [`android/TESTING.md`](android/TESTING.md).

## Comandos principales

| Comando                       | Qué hace                                                                     |
| :---------------------------- | :--------------------------------------------------------------------------- |
| `pnpm run dev`                | Inicia el servidor de desarrollo                                             |
| `pnpm run format`             | Da formato al código                                                         |
| `pnpm run lint`               | Revisa el código con ESLint                                                  |
| `pnpm run verify:fast`        | Comprueba tipos, pruebas unitarias, integridad de pruebas y especificaciones |
| `pnpm run verify:invariants`  | Prueba la política de acceso, las notas y el modelo académico                |
| `pnpm run check:rules`        | Prueba las reglas de Firebase en los emuladores (requiere Java 21)           |
| `pnpm test`                   | Compila para producción y ejecuta las pruebas unitarias y de HTML            |
| `pnpm qa`                     | Recorre en el navegador las áreas afectadas por tus cambios                  |
| `pnpm run cloudflare:preview` | Sirve el resultado de `pnpm run cloudflare:build` en un Worker local         |

Las variables de entorno están explicadas en [`.env.example`](.env.example). La publicación ocurre desde GitHub Actions al integrar cambios en `main`, primero en staging y luego en producción; consulta la [guía de staging](docs/operations/staging.md).

## Estructura del repositorio

```text
app/          Rutas, pantallas (app/views/) y API de Next.js
components/   Componentes de interfaz compartidos
lib/          Lógica de dominio y servicios
db/           Esquema de Turso; sus migraciones están en drizzle/
cloudflare/   Servidor del Worker: archivos, operaciones y tareas programadas
firebase/     Reglas de seguridad y lógica de cuestionarios, notas y avisos
android/      Aplicación Android; ios/ contiene un proyecto inicial sin publicar
tests/, qa/   Pruebas unitarias y recorridos en el navegador
openspec/     Especificaciones del comportamiento vigente
docs/         Documentación técnica, institucional y legal
```

## Documentación

- [Guía de contribución](CONTRIBUTING.md): ramas, commits y proceso de revisión.
- [Política de seguridad](SECURITY.md): cómo informar una vulnerabilidad.
- [Producto](PRODUCT.md): a quién está dirigido y qué principios sigue.
- [Sistema de diseño](DESIGN.md): colores, tipografía y componentes.
- [Registros de decisiones](docs/adr/): Turso y Firestore, Capacitor, roles, pruebas y Cloudflare.
- [Configuración de Firebase](firebase/README_CONFIGURACION_FIREBASE.md): proyectos, roles y reglas.
- [Comparación con Moodle y ADECCA](docs/institutional/moodle-adecca-comparison.md): capacidades y condiciones pendientes para una adopción institucional.
- [Carpeta legal](docs/legal/README.md): borradores sobre tratamiento, retención y ubicación de los datos.
- [`AGENTS.md`](AGENTS.md): reglas que siguen los agentes de IA que trabajan en el repositorio.

## Licencia

El código se distribuye bajo la [licencia MIT](LICENSE).
