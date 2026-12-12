# ADR-001: Puertos desacoplados y validación diferida para el módulo IES (HU-01)

- **Estado:** Sustituida por ADR-003
- **Fecha:** 2026-12-10
- **Contexto:** La rama `feat/HU-01-admin-instituciones` se implementa antes de que estén disponibles `schema.prisma` (a cargo de Backend 1), la librería de schemas de validación, los módulos transversales de autenticación/permisos (`hu-23` / `hu-21`), auditoría (`hu-22`) y modelos de calificación (`hu-03`).
- **Decisión:**
  1. Desacoplar `IesService` mediante puertos inyectables (`IES_REPOSITORY`, `IES_TRANSACTION_RUNNER`, `IES_AUDIT_LOGGER`, `GRADING_MODEL_AVAILABILITY`) con adaptadores en memoria / no-op temporales en `src/ies/ies.ports.ts`.
  2. Realizar validación defensiva de tipos y reglas de negocio en `src/ies/ies.validation.ts` e `IesService` sin introducir aún dependencias externas (`zod` / `class-validator`) hasta que el equipo cierre la estrategia de schemas.
  3. Usar el prefijo de controlador `@Controller('api/ies')` y montar Swagger en `api/docs` en `src/main.ts` sin activar `setGlobalPrefix('api')` global para no romper rutas raíz (`GET /`) ni colisionar con el montaje futuro de Better Auth (`/api/auth`).
- **Consecuencias:**
  - Todas las reglas de negocio (`BORRADOR` inicial, unicidad `nit`, bloqueo `ACTIVA`, aislamiento `OPERADOR_IES`, contrato de auditoría transaccional y Swagger) quedan operativas y verificadas con pruebas unitarias y E2E desde ahora.
  - La integración con Prisma, Better Auth, Bitácora y `@nestjs/event-emitter` requerirá únicamente reemplazar los providers en `IesModule` y añadir guards/decorators sobre `IesController`.
