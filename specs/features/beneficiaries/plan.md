# Plan de beneficiarios

## Componentes

- `BeneficiariesController`, `BeneficiariesService`, `BeneficiariesModule`.
- Esquemas de alta, edición, consulta, cambio de estado y respuesta.
- Entidad `Beneficiary` (`beneficiaries.types.ts`) y `BeneficiaryMapper`.
- DAO abstracto `BeneficiaryDao`; enlazado a `PrismaBeneficiaryDao`. `findByIdForUpdate` bloquea la fila (`SELECT ... FOR UPDATE`, el mismo patrón que las fichas de HU-08), `findProgramForShare` lee el programa con `FOR SHARE` dentro del alta e `isIesReady` dice si el esquema de la IES existe, sin crear nada.
- DAO abstracto `StudentAccountDao`; `PrismaStudentAccountDao` cambia nombre y correo de la cuenta y, si el correo cambia, `revokeCredentials` borra sus enlaces pendientes y sesiones.
- `ConcurrencyLimitInterceptor` (`common/interceptors`), con los valores de `IMPORT_UPLOADS`, compartido por las dos rutas de carga.
- Puertos `IesDirectory` (servicio público de HU-01) y `ProgramDirectory` (servicio público de HU-02).
- Reglas puras de transición de estado (`rules/status-transitions.ts`).
- Lectura y validación del libro XLSX de carga masiva (`import/`) y `BeneficiaryImportService`.

## Pasos

1. Contratos y validación con Zod.
2. Controlador documentado.
3. Pruebas de esquemas y e2e de permisos.
4. Entidad, DAO abstracto y mapper (hecho); DAO Prisma por esquema de IES (hecho).
5. Alcance por IES y reglas de transición (hecho en el servicio).
6. Carga masiva: lector endurecido, validación, caso de uso, ruta y persistencia (hecho).
7. Auditoría con `AuditLogger` (hecho, en la transacción del cambio).
8. Concurrencia de la edición, validación previa de la IES sin esquema y endurecimiento del lector con libros de Excel (hecho, 18/12/2026).
9. Cierre del 18/12/2026 (hecho): invalidación de enlaces y sesiones al cambiar el correo, límite de cargas simultáneas con `429`, programa bloqueado durante el alta y primera hoja tomada solo de `<sheets>`.
10. Pendientes que necesitan aprobación o a otras historias: informe de importación incompleta, decisiones de estado, eventos, orden de la bitácora y plantilla del frontend (ver [decisions.md](decisions.md) y `tasks.md`).
