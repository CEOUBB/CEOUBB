# Ambiente staging de CEOUBB

## Inventario canónico

| Recurso            | Staging                           | Producción                        |
| :----------------- | :-------------------------------- | :-------------------------------- |
| Firebase           | `centro-de-estudio-ubb-staging`   | `centro-de-estudio-ubb`           |
| Firestore          | `(default)`, `southamerica-west1` | `(default)`, `southamerica-west1` |
| Turso              | `ceoubb-staging`                  | `ceoubb`                          |
| Cloudflare Workers | `staging.ceoubb.com` / Preview    | Production (`ceoubb.com`)         |
| GitHub Environment | `Staging`                         | `Production`                      |

Staging no contiene una copia de producción. Su dataset ordinario usa cuatro identidades sintéticas, dos secciones y ocho matrículas deterministas. La carga de CEO-9 se genera por un proceso separado y nunca mediante el sembrado ordinario.

## Estado provisionado

- Firebase `centro-de-estudio-ubb-staging`: Firestore en `southamerica-west1` y Google Authentication. Los archivos y las operaciones del servidor funcionan en el Worker de Cloudflare ([ADR 0005](../adr/0005-cloudflare-backend.md)).
- Turso `ceoubb-staging`: cinco migraciones aplicadas; el sembrado repetido converge a 4 usuarios, 2 secciones y 8 matrículas.
- Firestore staging: 24 documentos sintéticos deterministas verificados.
- GitHub `Staging`: federación OIDC activa y `TURSO_AUTH_TOKEN` cifrado en el Environment.
- Las previews usan el Worker existente `ceoubb-preview` en `https://staging.ceoubb.com`, con Firebase y Turso separados de producción. Su dominio se configura fuera de la integración continua. El token individual de edición no administra subdominios de la cuenta ni rutas de la zona, y las direcciones `workers.dev` y de versión permanecen desactivadas.

El primer token Turso emitido durante el provisionamiento fue revocado antes de usarse. Sólo el reemplazo instalado en GitHub y Cloudflare permanece vigente.

## Variables y secretos

Cloudflare Workers (entorno `preview` y `staging`) define `NEXT_PUBLIC_CEOUBB_ENVIRONMENT=staging` y las variables `NEXT_PUBLIC_FIREBASE_*`, junto con `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` para `ceoubb-staging`. Cloudflare Workers Production conserva únicamente valores productivos.

El GitHub Environment `Staging` guarda el secreto de Turso con acceso acotado:

- `TURSO_AUTH_TOKEN`: token dedicado a `ceoubb-staging`.

La prueba institucional P0.7 usa email/password sólo como proveedor temporal para cuentas sintéticas verificadas `load-*`; el workflow lo deshabilita al consolidar. El acceso normal de Staging continúa usando Google. Procedimiento y salvaguardas: [`capacity-load-test.md`](capacity-load-test.md).

La URL no secreta de `ceoubb-staging` queda declarada en el workflow. Firebase no usa llaves JSON persistentes en staging. GitHub obtiene una credencial efímera mediante OIDC, limitada al repositorio `CEOUBB/CEOUBB`, al Environment `Staging` y a la cuenta `github-staging-deployer@centro-de-estudio-ubb-staging.iam.gserviceaccount.com`. `Production` conserva sus credenciales independientes y nunca comparte acceso con staging. Ningún valor secreto se copia a archivos versionados, logs o descripciones de PR.

## Flujo de publicación

1. Cada push a `main` invoca `.github/workflows/firebase-release.yml` con `promote_to_production: true` desde `.github/workflows/deploy.yml`.
2. El workflow verifica el commit, publica reglas e índices al alias `staging`, y ejecuta el sembrado. El código de `firebase/functions` se publica dentro del Worker de Cloudflare (ADR 0005).
3. Sólo después del éxito del mismo SHA continúa el despliegue web productivo en Cloudflare Workers.
4. La promoción Firebase productiva comienza sola cuando staging termina con éxito para el mismo SHA. El Environment `Production` no pide aprobación y sólo acepta `main` o tags `v*`.

Cada despliegue en PR genera un preview en Cloudflare Workers (`wrangler deploy --env preview`). El acceso y los redireccionamientos OAuth usan `https://staging.ceoubb.com`.

Para validar o resembrar staging localmente con credenciales dedicadas:

```powershell
$env:CEOUBB_ENVIRONMENT = "staging"
$env:FIREBASE_PROJECT_ID = "centro-de-estudio-ubb-staging"
$env:TURSO_DATABASE_URL = "libsql://ceoubb-staging-<organizacion>.turso.io"
$env:TURSO_AUTH_TOKEN = "<token-staging>"
$env:FIREBASE_ACCESS_TOKEN = "<token-oauth-efimero>"
pnpm run staging:seed
```

La ejecución es idempotente. Cualquier identificador Firebase distinto al staging canónico o cualquier host Turso sin `ceoubb-staging` aborta antes de escribir.

## Rollback e incidentes

- Si staging falla, producción queda bloqueada y se corrige el mismo commit o uno posterior.
- Revertir el código no borra staging ni sus evidencias.
- Un error de fixture se corrige en el manifest y se vuelve a sembrar; no se copia producción para “arreglar” staging.
- Si el token Turso se expone, usar `Invalidate All Tokens` sólo en `ceoubb-staging`, emitir un reemplazo y actualizar GitHub `Staging` y Cloudflare antes de reintentar.
- El borrado del proyecto, base o tokens es una operación destructiva separada, fuera del rollback normal.
- P0.7 conserva evidencia aprobada para el commit Vercel probado; el hosting Cloudflare vigente requiere una medición separada. RPO y RTO continúan como objetivos hasta completar P0.8.
