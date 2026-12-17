# Auditoría del backend al 14 de diciembre de 2026

> **Histórica.** Describe `develop` en `cbedea6` (14-12-2026). Desde entonces se persistieron IES, periodos, beneficiarios y bitácora, y entraron los modelos de calificación; varios hallazgos ya no aplican. El índice de auditorías está en [README.md](README.md).

Revisión de `develop` en `cbedea6`, 334 archivos versionados. Criterio funcional basado en [diseño §14.2](../diseno-funcional/diseno-funcional-v1.0.md), [requisitos](../../specs/requirements.md), módulos registrados en `src/app.module.ts`, contratos, persistencia y pruebas. Se considera cerrado un bloque cuando se puede completar el flujo con datos persistentes y sus reglas obligatorias. Quedan fuera las demás ramas, el frontend, los servicios desplegados y las fases 2 y 3.

**Dictamen: el MVP aún no está listo para producción.** De ocho bloques, tres tienen implementación parcial en la API y cinco carecen de flujo operativo. Ninguno se puede cerrar íntegramente. El recuento mide bloques funcionales, sin estimar esfuerzo ni porcentaje de código.

## Estado por funcionalidad

«Implementado» indica que el flujo existe en el backend revisado. La validación de producción y las dependencias externas se detallan en la sección de pruebas.

| Funcionalidad                      | Estado       | Evidencia o brecha                                                                         |
| ---------------------------------- | ------------ | ------------------------------------------------------------------------------------------ |
| Autenticación                      | Implementado | Inicio de sesión, JWT, renovación, perfil y cierre de sesión con Better Auth.              |
| Recuperación de contraseña         | Implementado | Enlaces temporales y restablecimiento. Falta verificar la entrega real del correo.         |
| Roles y permisos                   | Implementado | ADMIN, SUPERVISOR, IES_OPERATOR y STUDENT con restricciones de alcance.                    |
| Administración de usuarios (HU-21) | Parcial      | Falta validar el ciclo de un operador asociado a una IES persistida.                       |
| IES (HU-01)                        | Parcial      | Datos en memoria y activación pendiente de la publicación real de modelos.                 |
| Periodos académicos (HU-05)        | Parcial      | Calendario y ciclo de vida en memoria.                                                     |
| Beneficiarios (HU-06)              | Incompleto   | Crear, listar, consultar, editar y cambiar estado devuelven HTTP 501 con entradas válidas. |
| Bitácora                           | Parcial      | Consulta disponible y registro de usuarios. Faltan cambios críticos de IES y periodos.     |
| Programas académicos               | Pendiente    | Existe estructura de datos.                                                                |
| Modelos M1–M4                      | Pendiente    | Faltan configuración, publicación, versionado y herencia.                                  |
| Ficha de seguimiento               | Pendiente    | Hay tablas, falta el flujo de generación y edición.                                        |
| Cálculo de notas                   | Pendiente    | Falta aplicar los modelos al cálculo de calificaciones.                                    |
| Promoción de semestre              | Pendiente    | Falta operación individual y masiva.                                                       |
| Autorreportes                      | Pendiente    | Hay modelo de datos, faltan ventanas y envío.                                              |
| Plan de condonación                | Pendiente    | Hay modelos de datos, falta el flujo operativo.                                            |
| Evidencias                         | Pendiente    | Falta gestionar archivos.                                                                  |
| Semáforo de riesgo                 | Pendiente    | Falta el motor de cálculo.                                                                 |
| Reportes y exportaciones           | Pendiente    | Sin endpoints operativos.                                                                  |

## Fortalezas técnicas

El backend organiza los módulos de NestJS en controladores, servicios, DAO y mappers. Zod valida las entradas. Better Auth gestiona la autenticación y el sistema de permisos limita el acceso por rol. Prisma separa el esquema público de los esquemas por institución e incluye migraciones y semillas.

El repositorio cuenta con Swagger, OpenAPI, documentación funcional, decisiones arquitectónicas, pruebas automatizadas y flujos de integración continua. El diseño de datos está más avanzado que los servicios que deben utilizarlo.

## Alcance del MVP

| Bloque               | Evidencia disponible                                                                                                              | Qué falta para aceptarlo                                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuración        | Parcial. HU-01 alta, consulta, edición y reglas de estado. HU-05 calendario, apertura, cierre, reapertura y excepciones por IES.  | Persistir IES, periodos y excepciones. Administrar programas, configurar M1–M4 con escala, mínima, cortes y pesos, publicar versiones, activar la IES y aplicar la herencia. |
| Estudiantes          | Parcial. HU-06 tiene permisos, validación y cinco operaciones declaradas. Existen modelos de beneficiario, historial y promoción. | Resolver los cinco 501, aislar por IES, vincular la cuenta, aplicar transiciones con historial y ofrecer importación y promoción individual y masiva.                        |
| Ficha de seguimiento | Hay tablas y un evento de apertura.                                                                                               | Crear fichas sin duplicados, capturar cortes según modelo y plazo, calcular notas final y estimada, registrar asistencia, inglés y observaciones, consolidar y exportar.     |
| Autorreportes        | Modelo SelfReport.                                                                                                                | Habilitar marzo, junio, septiembre y diciembre, garantizar un envío por ventana, informar al estudiante y exportar la tendencia.                                             |
| Condonación          | Modelos de plan, versiones, actividades y evidencias.                                                                             | Permitir edición tras rechazo, catálogo con «Otra», carga y consulta de archivos por estudiante y semestre.                                                                  |
| Riesgo               | Modelo RiskAssessment.                                                                                                            | Calcular y consultar semáforos académico y general con umbrales configurables y tendencia básica.                                                                            |
| Reportes             | Sin rutas de exportación en el contrato.                                                                                          | Exportar el conjunto completo con filtros y formato institucional, consolidar cortes por fila y generar reportes de riesgo y cumplimiento.                                   |
| Seguridad y bitácora | Parcial. Login, JWT, renovación, cierre, perfil, recuperación, roles y permisos. Administración de cuentas y lectura de bitácora. | Integrar operadores y estudiantes con datos reales. Registrar todos los cambios críticos y probar aislamiento y trazabilidad de extremo a extremo.                           |

Los modelos de `prisma/tenant/schema.prisma` y las migraciones constituyen trabajo reutilizable. Los flujos ausentes se contrastaron con los módulos activos y las 33 operaciones en 25 rutas de [OpenAPI](../openapi.json).

## Hallazgos prioritarios

1. **Bloqueante. Los datos institucionales se pierden al reiniciar.** En `src/modules/ies/ies.module.ts:17` y `src/modules/academic-periods/academic-periods.module.ts:22-26` se inyectan tres DAO en memoria. Dos réplicas pueden mostrar datos distintos. Conectar Prisma y probar creación, reinicio, lectura, unicidad concurrente y reversión ante fallo.
2. **Bloqueante. Usuarios e IES tienen fuentes distintas.** `UsersService.assertIesIsUsable` consulta la memoria, mientras `BetterAuthUsersDao` persiste usuarios y `prisma/schema.prisma:70` exige una IES existente. Una IES de la semilla puede no encontrarse y una creada por HTTP puede carecer de fila para la relación. Es una inferencia del código. `test/users.integration-spec.ts` sustituye IesService por un objeto vacío. Probar crear IES, asignar operador, iniciar sesión y comprobar el alcance frente a una segunda IES.
3. **Bloqueante. Beneficiarios devuelve 501.** En `src/modules/beneficiaries/beneficiaries.service.ts` crear, listar, consultar, editar y cambiar estado terminan en la misma excepción. `test/beneficiaries.e2e-spec.ts:40-44` exige expresamente ese resultado. Sustituir esas expectativas al implementar la persistencia y comprobar los datos tras cada operación.
4. **Alta. La activación y las fichas no tienen un flujo completo.** `PendingGradingModelAvailability` siempre devuelve falso. Existe `handleGradingModelPublished` pero falta el publicador real. `PeriodLifecycleService.open` llama a un publicador vacío. Verificar publicación del primer modelo, activación y generación de una ficha por estudiante elegible incluso ante reintentos.
5. **Alta. La bitácora puede quedar incompleta.** `src/common/common.module.ts:12-14` conecta un ejecutor sin rollback y adaptadores vacíos para eventos y auditoría. El interceptor global solo procesa métodos decorados, actualmente cuatro en usuarios. Si falla el registro, escribe en el log y conserva la respuesta exitosa. Definir garantía de persistencia, probar fallo inducido y verificar actor, motivo, entidad e historial.
6. **Media. La invitación puede fallar después del alta.** `src/modules/users/password-link-invitation.ts` captura errores de generación o envío y solo los registra. Añadir seguimiento y reenvío verificable. Probar entrega con el proveedor configurado.
7. **Media. Las métricas locales incluyen otras ramas.** Los patrones de Vitest descubrieron 119 archivos unitarios y 30 E2E al incluir `.claude/worktrees`. Excluir esa carpeta en ambas configuraciones. El adaptador de `test/support/test-api.ts` usa memoria, por lo que los E2E no certifican PostgreSQL.

## Verificación local

En Windows con Node 22.20.0 y npm 11.4.2 pasaron generación de ambos clientes Prisma, build, tipos, Oxlint, ESLint, formato, CSpell, Knip, estructura mediante Git sh y Spectral sobre el contrato guardado. Varias dependencias avisan que requieren una revisión superior de Node 22. La primera instalación falló al descargar el motor Prisma y la generación posterior terminó correctamente.

| Comando acotado a la rama                       | Resultado                                                                        |
| ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run test:cov -- --exclude "**/.claude/**"` | 227 aprobadas en 34 archivos. Líneas 91,43 %, ramas 85,06 %, sentencias 91,16 %. |
| `npm run test:e2e -- --exclude "**/.claude/**"` | 48 aprobadas en 8 archivos.                                                      |

### Integración y despliegue

`npm run test:integration` terminó con 24 pruebas aprobadas, 16 omitidas y una fallida en seis archivos. Pasaron esquema, reglas de base de datos y semillas sobre PostgreSQL. En una segunda ejecución aislada, usuarios y tenants volvieron a fallar durante la preparación con `spawnSync npx ENOENT` en Windows. Usar `process.execPath` y el CLI local de Prisma como en `test/database-schema.integration-spec.ts`. Estas omisiones dejan sin certificar las reglas de concurrencia de usuarios y el aislamiento entre IES.

La prueba de la imagen de producción superó 300 segundos. No se pudo confirmar el arranque ni la desactivación de Swagger en la imagen. Medir por separado construcción y arranque. Excluir `.claude/` en `.dockerignore` para evitar que los cinco directorios de trabajo locales entren en el contexto de Docker. No se confirmó que fueran la causa del tiempo agotado.

Existen flujos de CI, análisis y publicación en `.github/workflows`. No se verificaron resultados remotos de SonarQube, Trivy ni despliegue. El endpoint `/health` solo comprueba que el proceso responde. Añadir una comprobación de disponibilidad de base de datos para el despliegue.

## Plan de trabajo por prioridad

### Prioridad 0 — Bloqueantes

- [ ] Persistir las IES con Prisma.
- [ ] Persistir periodos y excepciones por IES con Prisma.
- [ ] Implementar transacciones con reversión ante fallos.
- [ ] Integrar usuarios con IES persistidas.
- [ ] Registrar todos los cambios críticos en la bitácora persistente.
- [ ] Corregir la ejecución de las pruebas de integración de usuarios y aislamiento entre IES.
- [ ] Verificar el arranque y la configuración de la imagen de producción.

### Prioridad 1 — Núcleo funcional

- [ ] Administrar programas académicos.
- [ ] Configurar modelos M1–M4.
- [ ] Publicar y versionar modelos, activar la IES y aplicar la herencia.
- [ ] Implementar alta, listado, consulta, edición y cambio de estado de beneficiarios.
- [ ] Validar transiciones y conservar el historial de estados.
- [ ] Implementar la importación masiva.

### Prioridad 2 — Seguimiento académico

- [ ] Generar fichas automáticamente al abrir un periodo.
- [ ] Registrar notas por cortes.
- [ ] Calcular calificaciones finales y estimadas.
- [ ] Registrar asistencia, inglés y observaciones.
- [ ] Implementar promoción de semestre individual y masiva.

### Prioridad 3 — Cierre del MVP

- [ ] Habilitar autorreportes por ventana.
- [ ] Completar el plan de condonación.
- [ ] Gestionar evidencias.
- [ ] Calcular semáforos de riesgo.
- [ ] Entregar reportes y exportaciones.

## Orden sugerido de entrega

1. Unificar persistencia de IES y periodos, aprovisionamiento por IES, usuarios, transacciones y bitácora. Verificar el ciclo de operador después de reiniciar.
2. Completar programas y publicación de modelos junto con beneficiarios e historial. Verificar una matrícula real en dos instituciones aisladas.
3. Abrir periodo, generar fichas, cargar y calcular notas, cerrar y promover. Probar los cuatro modelos y las excepciones de plazo.
4. Completar autorreportes y condonación, luego riesgo y exportaciones. Probar exportes con más de 20 registros y conciliar totales con los datos fuente.

Actualizar después `specs/requirements.md`, especialmente IES-006, PER-008 y AUD-001. Distinguir reglas aisladas de funcionalidades conectadas. El diseño fija el 31 de diciembre de 2026 como objetivo. Sin estimaciones y capacidad del equipo no se puede confirmar esa fecha.

## Evaluación final

| Aspecto                     | Evaluación                        |
| --------------------------- | --------------------------------- |
| Arquitectura                | Buena                             |
| Calidad del código          | Buena según los controles locales |
| Diseño de base de datos     | Avanzado                          |
| Autenticación               | Avanzada                          |
| Persistencia funcional      | Incompleta                        |
| Integración entre módulos   | Parcial                           |
| Cobertura automatizada      | Buena sobre el código existente   |
| Cumplimiento del MVP        | Incompleto                        |
| Preparación para producción | Aún no apto                       |

**Riesgo de plazo alto** si se mantiene el alcance completo para el 31 de diciembre de 2026. La principal dependencia es que usuarios, IES y periodos compartan datos persistentes y transacciones fiables. Se recomienda cerrar esa integración y verificarla antes de ampliar los flujos académicos.

La auditoría se limitó a documentar los hallazgos. No se modificaron el código funcional ni las historias de usuario.
