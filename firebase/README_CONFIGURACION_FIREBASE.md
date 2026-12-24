# Configuración de Firebase

El proyecto usa Firebase Authentication, Cloud Firestore y Cloud Messaging. Cloud Functions y Cloud Storage no se despliegan: el código de `firebase/functions/` se ejecuta dentro del Worker de Cloudflare y los archivos se guardan en Workers KV ([ADR 0005](../docs/adr/0005-cloudflare-backend.md)). Los emuladores de pruebas sí usan los cuatro servicios.

## Proyectos

| Ambiente   | Proyecto y alias de la CLI                  | Firestore            |
| :--------- | :------------------------------------------ | :------------------- |
| Staging    | `centro-de-estudio-ubb-staging` (`staging`) | `southamerica-west1` |
| Producción | `centro-de-estudio-ubb` (`production`)      | `southamerica-west1` |

Los alias están en `firebase/.firebaserc`. No existe un alias `default`, para que ningún comando apunte a un proyecto por descuido. La aplicación Android es `cl.ubb.centroestudio`.

## Publicar reglas e índices

No ejecutes `firebase deploy` directamente contra producción. `.github/workflows/firebase-release.yml` verifica el commit, publica las reglas y los índices en staging, carga los datos de prueba y, tras la aprobación del ambiente `Production`, publica el mismo commit en producción. La operación completa está en la [guía de staging](../docs/operations/staging.md).

Antes de proponer un cambio en las reglas, ejecuta `pnpm run check:rules`. Todo cambio en `firebase/storage.rules` debe repetirse en `cloudflare/files.ts`; las pruebas comparan ambos.

## Cuentas y roles

- `@alumnos.ubiobio.cl` entra como estudiante y `@ubiobio.cl` como docente. Cualquier otro dominio se rechaza.
- El rango `owner` no se obtiene del correo. Se guarda en Turso (`users.role = 'owner'`), se copia a `users/{uid}.role` en Firestore y las reglas lo leen con `role()`. Para otorgarlo hay que actualizar ambos registros.
- Una cuenta `owner` puede suspender o restablecer otras cuentas, pero no puede degradar a otra cuenta `owner`.

## Aislamiento por matrícula

Las reglas solo abren `courses/{seccionId}/**` si existe `enrollments/{uid}/sections/{seccionId}`. Ese documento lo escribe el servidor desde `lib/services/enrollment-projection.ts` y ningún cliente puede modificarlo. Sin él, el portal no muestra el contenido del ramo.

El servidor necesita estas variables:

- `FIREBASE_SERVICE_ACCOUNT_EMAIL`
- `FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY`
- `FIREBASE_PROJECT_ID`

## Historial de notas

Las notas se escriben solo mediante las operaciones del servidor `saveAuditedStudentScores` y `saveAuditedGradebook`, que registran cada cambio en `gradeAudit`. Las reglas rechazan toda escritura directa.

Al revertir una versión, no borres documentos de `gradeAudit` ni restaures las reglas que permitían escribir notas desde el cliente: se perdería la garantía del historial.
