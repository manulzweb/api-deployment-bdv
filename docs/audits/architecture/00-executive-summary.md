# 0. Resumen ejecutivo

1. **¿Qué tan buena es la arquitectura actual?** Buena: 73/100. Es un monolito modular sano, con capas claras, complejidad baja y sin ciclos entre módulos. Lo más débil es la operación: vistas compartidas, trabajo en segundo plano y vigilancia.
2. **¿Principales fortalezas?** Acceso denegado por defecto en las 139 rutas; un esquema por universidad elegido solo desde datos de confianza; reglas de negocio puras y probadas; auditoría de negocio en la misma transacción; trabajo de riesgo y reportes guardado en PostgreSQL; pruebas con PostgreSQL y Redis reales.
3. **¿Problemas reales?** Ocho P1. Cuatro son defectos del sistema: las vistas comunes se rehacen cada 10 s (ARCH-001); una universidad puede dejar sin vistas a todas (ARCH-002); las fichas de un periodo se generan una sola vez y fallan con 4000 estudiantes (ARCH-003); la promoción usa un semestre antiguo (ARCH-004). Los otros cuatro son de operación: copias sin ensayar (ARCH-007), worker sin vigilancia (ARCH-008), comprobaciones que no se ejecutan solas (ARCH-015) y ADMIN sin segundo factor (ARCH-023).
4. **¿Hay deuda técnica significativa?** Moderada y localizada. No hay código que obligue a reescribir. El registro de deuda está desactualizado y hay que revisarlo antes de planificar con él.
5. **¿Qué módulos requieren más atención?** `academic-tracking`, `promotions`, `academic-periods` y los scripts de migración por universidad. Después, `users` y la auditoría, y `condonation-plans`.
6. **¿Qué no debería modificarse?** El aislamiento por esquema, los contratos DAO, las reglas puras, `risk_jobs`, la separación API/worker, la autorización por defecto y `beneficiaries` como módulo.
7. **¿Conviene reorganizar las carpetas?** No. Ningún hallazgo se arregla moviendo archivos.
8. **¿Conviene agrupar módulos por dominios?** Ahora no. El acoplamiento que queda está en las tablas. Basta un mapa de dominios en la documentación.
9. **¿Conviene la arquitectura hexagonal?** No de forma estricta. Ya hay puertos donde existe una segunda implementación o un doble de prueba.
10. **¿Qué ganamos con cada cambio?** Ver el beneficio de cada ficha en [10](10-findings.md). En conjunto: que una universidad no afecte a las demás, que no se pierda trabajo ni semestres y que los fallos se vean antes que las quejas.
11. **¿Qué sería sobreingeniería?** `domains/`, `infrastructure/`, un `index.ts` por módulo, hexagonal estricta, CQRS, microservicios, Dependency Cruiser y RLS por ahora.
12. **¿Cuánto costaría?** Unas 57-92 h para resolver los ocho P1 y medir con volumen; unas 128-209 h el plan completo. Con los P3 y el antivirus, unas 170-286 h. No incluye el frontend. Son estimaciones.
13. **¿Qué riesgos tendría?** Sobre todo un 409 nuevo al promover, el orden de bloqueos en condonación y la auditoría de usuarios. El resto es de riesgo bajo.
14. **¿Cómo verificaremos la mejora?** Con la métrica de cada hallazgo y las reglas de [14](14-fitness-functions.md).
15. **¿Orden óptimo?** Comprobaciones automáticas, vistas, copias con ensayo, semestre, fichas, worker y filtros de alcance, medición, aislamiento entre universidades y segundo factor. Detalle en [15](15-refactoring-roadmap.md).

## Decisiones que necesita tomar el negocio

- ¿Se puede cerrar un periodo con estudiantes activos sin ficha? (ARCH-005)
- ¿Suspender y reactivar debe exigir revisión de nuevo? (ARCH-006)
- ¿Qué pasa con una promoción si se corrige la nota después? (ARCH-018)
- ¿Puede una misma persona solicitar y aprobar? (ARCH-029)
- ¿Cuántos datos se pueden perder y cuánto puede durar una caída? (RPO y RTO, ARCH-007)
- ¿Cómo recupera su cuenta un ADMIN que pierde el segundo factor? (ARCH-023)
- ¿Es correcto un 409 que obligue a reevaluar si cambió el semestre? (ARCH-004)

## Límite de esta auditoría

Está completa como revisión estática. **No** es una validación de rendimiento, recuperación ante desastres ni cumplimiento del diseño funcional.
