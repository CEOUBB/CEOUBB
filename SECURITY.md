# Política de seguridad

Centro de Estudio UBB guarda información académica de personas reales. Agradecemos cualquier aviso que ayude a protegerla.

## Informar una vulnerabilidad

**No abras un issue público.** Escribe a `contacto@ceoubb.com`, con copia a `felipearce.2004@gmail.com`, e incluye:

- qué encontraste y qué permitiría hacer;
- los pasos para reproducirlo;
- la dirección, la pantalla, la regla o el archivo afectado;
- a quién podría perjudicar.

Confirmaremos la recepción en un plazo máximo de **48 horas**. Después evaluaremos el problema, te contaremos cómo lo resolveremos y te avisaremos cuando la corrección esté publicada. Pedimos no divulgarlo antes de ese momento.

## Al investigar

- Usa tu propia cuenta o un [entorno local](README.md#ejecutarlo-en-tu-equipo) con datos ficticios.
- Detente si llegas a ver datos de otra persona. No los copies ni los compartas, y cuéntanos lo ocurrido.
- No hagas pruebas que interrumpan el servicio, envíen mensajes masivos o modifiquen información ajena.

## Versiones con soporte

| Componente                                  | Soporte                        |
| :------------------------------------------ | :----------------------------- |
| Portal web y servidor (`ceoubb.com`)        | Versión publicada desde `main` |
| Aplicación Android (`cl.ubb.centroestudio`) | Última versión publicada       |
| Versiones anteriores y copias de terceros   | Sin soporte                    |

## Cómo protegemos los datos

- **Acceso.** Solo entran cuentas institucionales de la Universidad del Bío-Bío, y el rol se obtiene del dominio del correo.
- **Aislamiento.** Cada ramo exige una matrícula activa. Las notas son visibles para su titular, el equipo docente autorizado de la sección y la administración de la plataforma.
- **Permisos.** Lo que no está permitido de forma explícita se rechaza, tanto en el servidor como en las reglas de Firestore.
- **Ubicación.** Firestore está en Santiago de Chile (`southamerica-west1`). La base de datos académica está en Estados Unidos (Turso, `aws-us-east-1`) y los archivos, en la red global de Cloudflare. El detalle por proveedor está en el [registro de residencia y transferencias](docs/legal/04-residencia-subencargados-y-transferencias.md).

El tratamiento de datos personales se rige por la **Ley N° 19.628**, modificada por la **Ley N° 21.719**, vigente desde el 1 de diciembre de 2026. La [política de privacidad](https://ceoubb.com/privacidad) explica qué datos se usan y cómo ejercer tus derechos.
