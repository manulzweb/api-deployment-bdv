# Especificación de la bitácora (HU-24)

## Requisitos

- Toda acción sensible queda registrada: usuario, rol, IES, acción, entidad, estudiante, valor anterior y nuevo, motivo e IP.
- Las rutas marcadas con `@Auditable` se registran con `AuditInterceptor`.
- Las acciones que lo exigen requieren un motivo de 5 a 500 caracteres.
- Los valores sensibles (contraseñas, tokens) se sanean antes de guardarse.
- La tabla es de solo inserción.
- `GET /audit` lista registros paginados con filtros.
- `GET /audit/student/:studentId` devuelve el historial de un estudiante.
- Solo `ADMIN` tiene `audit-log:view`. Un operador que pida otra IES recibe `403`.

## Criterios de aceptación

- Una acción auditada sin usuario autenticado falla.
- Una acción que exige motivo y no lo trae responde `400`.
- `dateFrom` posterior a `dateTo` responde `400`.
- `UPDATE` o `DELETE` sobre `audit_logs` falla en la base de datos.
