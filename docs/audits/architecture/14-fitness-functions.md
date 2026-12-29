# 14. Controles automáticos de arquitectura

Todo se puede hacer con lo ya instalado. No se ha cambiado nada.

| Regla                         | Herramienta          | Hoy                   | Propuesta                                                              | Bloquea              |
| ----------------------------- | -------------------- | --------------------- | ---------------------------------------------------------------------- | -------------------- |
| Sin ciclos                    | Vitest               | Sí                    | Mantener                                                               | Sí                   |
| `database` no importa módulos | Vitest               | No; 0 infracciones    | Añadir                                                                 | Sí                   |
| DAO ajenos                    | Vitest               | Sí, excepto el worker | Incluir el worker                                                      | Sí                   |
| Importaciones internas        | Vitest               | No                    | Solo `*.module`, `*.service`, `*.types`; lista que solo puede bajar    | Sí                   |
| Escritura en tablas ajenas    | Vitest               | No                    | Lista de dueños y excepciones                                          | Sí                   |
| Conversión de transacciones   | Script de estructura | No                    | `tx as` solo en `database/`                                            | Sí, tras ARCH-019    |
| Aislamiento por universidad   | Testcontainers       | Sí                    | Añadir vista ausente, esquema roto y totales marcados como incompletos | Sí                   |
| Alcance de rutas              | Vitest               | No                    | Tabla con las 139 rutas                                                | Sí                   |
| Contrato OpenAPI              | Script y Spectral    | Detecta diferencias   | Avisar de cambios incompatibles                                        | Informar primero     |
| Complejidad                   | ESLint               | No                    | Máximo 15 (hoy lo superan 2)                                           | Sí, tras corregirlas |
| Tipos estrictos               | TypeScript           | Sí                    | Mantener                                                               | Sí                   |
| Código y dependencias sin uso | Knip                 | Sí                    | Mantener                                                               | Sí                   |
| Duplicación                   | SonarQube            | Sin umbral activo     | Informar                                                               | No                   |
| Cobertura mínima              | Vitest               | No                    | 78 % líneas y 66 % ramas, subiendo                                     | Sí                   |

**Dependency Cruiser:** descartado por ahora; las pruebas ya leen el grafo de importaciones.
