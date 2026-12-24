# Guía de contribución

Gracias por ayudar a mejorar Centro de Estudio UBB. Para preparar tu equipo, sigue [«Ejecutarlo en tu equipo»](README.md#ejecutarlo-en-tu-equipo) en el README.

## Antes de empezar

- **Errores y propuestas:** abre un [issue](https://github.com/CEOUBB/CEOUBB/issues/new/choose) con la plantilla que corresponda. No incluyas nombres, correos, notas ni capturas con datos de personas reales.
- **Vulnerabilidades:** no las publiques en un issue. Sigue la [política de seguridad](SECURITY.md).
- **Cambios grandes:** conversa la idea en un issue antes de programar. Las especificaciones vigentes están en `openspec/specs/`.

## Flujo de trabajo

1. Crea una rama desde `main`. Los cambios no se envían directamente a `main`.
2. Haz el cambio y agrega o actualiza las pruebas que lo cubren.
3. Ejecuta las verificaciones.
4. Abre un pull request hacia `main` y completa la plantilla.

Nombra la rama según el tipo de cambio, por ejemplo `feat/calendario-mensual` o `fix/acceso-docente`.

## Commits

Los mensajes de commit y los títulos de los pull requests se escriben **en español** y siguen [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/). Un hook local y la integración continua lo comprueban.

| Tipo       | Uso                                             |
| :--------- | :---------------------------------------------- |
| `feat`     | Función nueva                                   |
| `fix`      | Corrección de un error                          |
| `docs`     | Documentación                                   |
| `style`    | Formato, sin cambios de comportamiento          |
| `refactor` | Reorganización del código, sin cambiar qué hace |
| `perf`     | Rendimiento                                     |
| `test`     | Pruebas                                         |
| `build`    | Compilación o dependencias                      |
| `ci`       | Integración continua                            |
| `chore`    | Mantenimiento                                   |

```text
feat(portal): agrega el selector de períodos académicos
fix(auth): corrige el rol de docentes con correo institucional
```

## Verificaciones

Ejecuta estos comandos antes de abrir el pull request:

```bash
pnpm run format
pnpm run lint
pnpm run verify:fast
pnpm run verify:invariants
pnpm test
```

Según lo que hayas modificado, agrega:

- `pnpm qa`, si cambiaste pantallas o comportamiento de la aplicación.
- `pnpm run check:rules`, si cambiaste reglas de Firebase, `cloudflare/` o permisos.
- Las pruebas de [`android/TESTING.md`](android/TESTING.md), si cambiaste la aplicación Android.

Los archivos de `tests/` están protegidos con sumas SHA-256. Si una prueba falla, corrige el código; no elimines la prueba ni reduzcas su exigencia. Cuando el comportamiento esperado cambia de verdad, actualiza la prueba, regenera las sumas con `node scripts/verify-test-hashes.mjs --generate` y explica el motivo en el pull request.

## Reglas que todo cambio debe respetar

1. **Roles.** El rol se obtiene del dominio del correo mediante `roleForEmail()` en `lib/access-policy.ts`. No repitas esa lógica en otro módulo. El rango `owner` se guarda en la base de datos y nunca se deduce del correo.
2. **Aislamiento por sección.** Los datos de un ramo solo se entregan a quien tiene una matrícula activa. Las reglas de `firebase/storage.rules` y `cloudflare/files.ts` deben cambiar juntas.
3. **Datos personales.** Usa datos ficticios en pruebas, ejemplos y capturas. No registres credenciales ni información de estudiantes.
4. **Aplicación móvil.** Las llamadas a complementos nativos pasan por `lib/mobile-bridge.ts` y no hacen nada en el navegador.
5. **Interfaz.** Usa los colores, la tipografía y los componentes de [`DESIGN.md`](DESIGN.md), y mantén el uso con teclado y lector de pantalla.
6. **Dependencias.** Usa solo `pnpm`. Consulta antes de agregar un paquete.

## Revisión

Para integrar un pull request, la rama debe estar al día con `main`, las conversaciones de revisión deben estar resueltas y estas comprobaciones deben aprobar:

- `Lint, Typecheck & Test`
- `Firebase Rules Emulator`

Otras comprobaciones, como Agent QA, Semgrep o Android CI, se ejecutan según los archivos modificados. Revisa sus resultados aunque no bloqueen la integración. [`CODEOWNERS`](.github/CODEOWNERS) indica quién revisa cada parte.

Al contribuir, aceptas que tu aporte se distribuya bajo la [licencia MIT](LICENSE).
