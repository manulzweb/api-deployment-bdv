# Plan de beneficiarios

## Componentes

- `BeneficiariesController`, `BeneficiariesService`, `BeneficiariesModule`.
- Esquemas de alta, edición, consulta, cambio de estado y respuesta.
- Entidad `Beneficiary` (`beneficiaries.types.ts`) y `BeneficiaryMapper`.
- DAO abstracto `BeneficiaryDao`; enlazado a `PrismaBeneficiaryDao`.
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
