# 15. Plan por entregas

Cada entrega es un PR pequeño. **Definition of Done común:** pruebas nuevas que fallan sin el cambio, todas las comprobaciones en verde, documentación y changelog al día, contrato HTTP igual salvo lo indicado y revisión de otra persona. **Vuelta atrás común:** revertir el PR; ninguna de las entregas 1-8 cambia la estructura de la base.

ARCH-001, 002 y 004 se confirmaron leyendo el código: el primer paso de su entrega es una prueba que reproduzca el problema.

| N.º | Objetivo y alcance                                                  | Hallazgos         | Archivos principales                                 | Depende de                                          | Pruebas y aceptación                                             | Riesgos                        | Horas |
| --- | ------------------------------------------------------------------- | ----------------- | ---------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------ | ----- |
| 1   | Comprobaciones automáticas y reglas de importación, como línea base | 015, parte de 020 | `.github/workflows`, `.husky`, `test/architecture`   | Minutos de CI o runner propio aislado de producción | PR de ensayo con un fallo                                        | Hooks lentos                   | 3-5   |
| 2   | Vistas solo cuando haga falta; el cierre falla si no existen        | 001, 002(a)       | `migrate-tenants.ts`, DAO de periodos                | 1                                                   | Dos pasadas sin cambios; vista ausente; bloqueo que desiste      | No reparar una vista perdida   | 4-7   |
| 3   | Copias independientes, aviso, ensayo de restauración, RPO y RTO     | 007, parte de 021 | `deploy/scripts`, `deploy/README.md`                 | Servidor de prueba y entidad                        | Fallo provocado; restauración real dentro de los objetivos       | Ninguno en la API              | 7-9   |
| 4   | Comprobar el semestre dentro de la transacción                      | 004               | `promotion-selection.ts`, DAO de beneficiarios       | 1; avisar del 409 al frontend                       | Los tres casos                                                   | Frontend sin preparar          | 3-5   |
| 5   | Fichas por lotes y revisión periódica en el worker                  | 003               | Suscriptor de periodo, DAO de fichas, `worker`       | 1                                                   | 4000 estudiantes; proceso que muere a mitad                      | Más trabajo periódico          | 8-14  |
| 6   | Errores y vigilancia del worker; tres filtros de alcance            | 008, 011          | `worker`, `deploy`, `audit`, `risk`, `alert-actions` | 1                                                   | Worker detenido detectado; STUDENT rechazado                     | Bajo                           | 4-6   |
| 7   | Medir con volumen                                                   | 013, 001          | Guion de medición                                    | 2, 5                                                | Tiempos por flujo                                                | Datos poco realistas           | 4-8   |
| 8   | Una universidad nueva o rota no afecta a las demás ni se oculta     | 002(b, c)         | `migrate-tenants.ts`, `reports`, `dashboard`         | 2                                                   | Columnas distintas; aviso de datos incompletos; cierre bloqueado | Campo nuevo en respuestas      | 8-14  |
| 9   | Segundo factor para ADMIN y SUPERVISOR, antes de abrir a producción | 023               | `auth`                                               | Recuperación definida y frontend                    | No hay sesión ADMIN sin segundo factor                           | Cuentas bloqueadas; migración  | 16-24 |
| 10  | Aviso de estudiantes sin ficha y marca de suspensión                | 005, 006          | `academic-periods`, `academic-tracking`              | Negocio                                             | Casos de cada ficha                                              | Migración: revertir exige otra | 8-14  |
| 11  | Pruebas de importación y siete flujos con servicios reales          | 016, 017          | `test/`                                              | 1                                                   | Flujos de ARCH-017, por orden                                    | Pruebas lentas                 | 20-30 |
| 12  | Plan bloqueado, auditoría de usuarios y concurrencia al cerrar      | 012, 009, 027     | `condonation-plans`, `users`, `audit`, `risk`        | Verificar better-auth                               | Dos conexiones; auditor que falla                                | Orden de bloqueos              | 15-25 |
| 13  | Rutas nativas y límite de acceso                                    | 010, 022          | `auth`                                               | Frontend                                            | Lista de rutas; dos IP                                           | Cortar una ruta usada          | 5-12  |
| 14  | Registros y especificaciones                                        | 021               | `docs`, `specs`                                      | -                                                   | Muestra de 20 entradas                                           | Ninguno                        | 6-10  |
| 15  | Transacciones con tipo, un módulo por PR                            | 019               | `database`, DAO                                      | 1                                                   | No compila la equivocada                                         | Muchos archivos                | 8-12  |
| 16  | Aviso al reabrir, límite de correo y cuota                          | 018, 014, 024     | `academic-periods`, `notifications`, `evidences`     | Negocio                                             | Casos de cada ficha                                              | Bajo                           | 9-14  |

## Total estimado

| Alcance                                     | Horas       |
| ------------------------------------------- | ----------- |
| Entregas 1-6                                | 29-46       |
| Entregas 1-9, los ocho P1                   | 57-92       |
| Entregas 1-16                               | 128-209     |
| P3, al tocar cada módulo                    | 26-53       |
| Antivirus (parte de ARCH-024), si se decide | 16-24       |
| **Todo**                                    | **170-286** |

No incluye el trabajo del frontend. Son sumas de estimaciones para una persona, no plazos garantizados. Son mayores que las de la primera versión porque ahora cuentan el segundo factor, la recuperación automática de fichas, el aviso de datos incompletos y más pruebas con servicios reales.
