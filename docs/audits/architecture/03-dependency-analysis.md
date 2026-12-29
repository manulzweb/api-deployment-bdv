# 3. Dependencias

- **Ciclos de importación:** 0. No hay `forwardRef`.
- **Módulos globales:** 8. Siete son transversales. El octavo, `grading-models`, es de negocio y existe para no crear un ciclo con `ies` (ARCH-028).
- **Más usados:** `auth` (15), `academic-periods` (7), `ies` y `risk` (5).
- **Con más dependencias:** `promotions` (7), `academic-tracking` y `grading-models` (5). Todas responden a reglas reales.
- **83 importaciones internas:** unas 65 van a servicios exportados, tipos o eventos y son correctas. Unas 18 llegan a detalles: 10 a `auth`, 2 a DAO ajenos, 4 a reglas, 1 a un esquema y 1 desde el worker.
- **Ciclo de datos:** `academic-periods` lee tablas de seguimiento y seguimiento importa `academic-periods`. No lo ven las pruebas de importación.

## Acoplamiento por tablas

| Quién escribe                         | Tabla ajena                       | Valoración                                              |
| ------------------------------------- | --------------------------------- | ------------------------------------------------------- |
| `condonation-plans`                   | `beneficiaries` y su historial    | Correcto hoy: compara estado, guarda historial y audita |
| `grading-models`                      | `tracking_records.version_id`     | Correcto: misma transacción                             |
| `promotions`, `notifications`, `risk` | `alerts`, `tasks`                 | Tres escritores; la de promociones va sin periodo       |
| `beneficiaries`                       | Cuentas y sesiones de better-auth | Justificado por la transacción                          |

## Principios

- **SOLID:** responsabilidades y dependencias bien resueltas. `Transaction = unknown` oculta contratos distintos (ARCH-019).
- **KISS y YAGNI:** complejidad baja; sobran cinco eventos sin suscriptor y algunas exportaciones.
- **DRY:** 0,81 % de duplicación. La que importa es de reglas: alcance (ARCH-011), modelo vigente (4 sitios) y validación del nombre de esquema (al menos 6).

`common/` no es un cajón de sastre: no importa módulos y casi todo tiene varios consumidores.
