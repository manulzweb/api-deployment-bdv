# Plan de la bitácora

## Componentes

- `AuditModule` (global), `AuditService`, `AuditController`.
- `@Auditable`, `AuditInterceptor`, `audited-request.ts` y `sanitize-audit-value.ts`.
- `AuditLogMapper` (fila y página → DTO de respuesta).
- Tabla `audit_logs` con trigger de solo inserción.

## Pasos

1. Migración con enum, tabla, índices y trigger.
2. Servicio de escritura y consulta con alcance.
3. Interceptor que lee motivo, entidad, estudiante e IP.
4. Saneamiento de valores sensibles.
5. Rutas de consulta paginadas.
6. Conectar IES y periodos a `AuditService` por el puerto `AuditLogWriter`, dentro de su transacción.
