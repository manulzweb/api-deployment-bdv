# 8. Pruebas y Quality Gate

| Capa                     | Resultado | Qué demuestra                                         |
| ------------------------ | --------- | ----------------------------------------------------- |
| Unitarias y arquitectura | 1587/1590 | Reglas, servicios y límites entre carpetas            |
| E2E                      | 227/227   | Rutas, permisos y validación, con DAO en memoria      |
| Integración              | 181/181   | PostgreSQL y Redis reales, concurrencia y aislamiento |

Las e2e **no** demuestran SQL, triggers, bloqueos ni auditoría, y ninguna prueba une HTTP con PostgreSQL (ARCH-017).

## Pruebas con servicios reales

Conviene añadir pruebas con NestJS, PostgreSQL y Redis reales en un entorno aislado, sin duplicar las 227 e2e. Por orden: apertura y generación de fichas, cierre, promoción, importación, condonación, auditoría y aislamiento entre universidades, que ya tiene pruebas de integración.

## Menor cobertura unitaria y e2e

`notifications` 42 %, `alert-actions` 52 %, `audit` 58 %, `dashboard` 61 % y `promotions` 66 % de líneas. La integración añade parte y no se cuenta aquí.

## Qué debería bloquear un PR

- **Bloquear:** tipos, ESLint, oxlint, estructura y arquitectura, unitarias, e2e, integración, build con OpenAPI sin diferencias, Gitleaks y vulnerabilidades altas que tengan arreglo.
- **Solo informar:** Sonar, ortografía, nestjs-doctor y vulnerabilidades sin arreglo.
- **Falta:** mínimo de cobertura y aviso de cambios incompatibles de API.

Hoy los workflows están desactivados y solo corren solos el estilo de lo modificado, el formato del commit y los tipos (ARCH-015). **Reactivarlas va antes que cualquier refactor**, para tener una línea base. Sin minutos de GitHub Actions, la opción es un runner dedicado, aislado de producción y con Docker; mientras tanto, un comando local único.
