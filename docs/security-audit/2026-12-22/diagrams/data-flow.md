# Diagramas de flujo de datos

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Describe flujos de datos personales y sus controles y carencias. **No publicar en repositorio público.** No contiene secretos ni datos personales.

Fecha: 2026-12-21. Ramas: `main` @ `4c8631c` y `develop` @ `f967dee`. Cada flujo indica qué rama lo tiene. Los diagramas resumen el comportamiento leído en el código; no se verificaron en ejecución. Límites de confianza en [trust-boundaries.md](trust-boundaries.md); amenazas en [../threat-model.md](../threat-model.md).

## 1. Autenticación, sesión y JWT

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

Controles: JWT sin rol, rol leído de BD en cada petición, rechazo de `alg: none` y de HS256 con clave pública. Debilidades: sesión de 7 días deslizantes (ID-007); sin MFA (ID-004); login `main` sin límite por cuenta (ID-001); rutas nativas paralelas (ID-005); `refresh` y `logout` sin CSRF (ID-013).

## 2. Recuperación de contraseña

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

Debilidades: la ruta nativa `/api/auth/reset-password` no aplica la política de Nest (ID-005, API-003); token en la URL (PV-007); el cambio de correo por operador permite tomar la cuenta del estudiante (ID-003, DV-003).

## 3. Importación de beneficiarios (XLSX)

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

Debilidades: oráculo de existencia de documentos y correos en `validate` (PV-001, BL-005); hasta 1000 invitaciones por llamada (API-012, BL-010); `validate` sin rastro (API-010); en `develop` el semáforo de 8 es global (DX-005).

## 4. Subida y descarga de evidencias (`develop`)

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

Debilidades: sin antimalware (DX-003); sin cuota por estudiante (DX-004); archivo completo en memoria (DV-019); sin retención ni borrado (DX-014); sin cifrado en reposo (DP-006).

## 5. Exportes de reportes (`develop`)

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

Debilidades: la descarga no se audita, solo la generación (DV-009, DP-007); documentos de identidad en consultas y bitácora (DP-004); el trabajo corre en el mismo proceso con el heap por defecto (DX-015); el alcance se fija al encolar (DV-008, DV-015).

## 6. Escritura de auditoría

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

Debilidades: bitácora eludible por el dueño de la tabla (DB-003, DX-016); sin IP ni `request_id` (LG-003, LG-004); PII y texto libre en valores (DB-006, LG-005, DP-003); una auditoría de `/users` fuera de la transacción (ID-014, DB-004, LG-001).

## 7. Aislamiento por IES (multi-inquilino)

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

El aislamiento entre IES depende de la aplicación: pool único y sin RLS (DB-002); `main` usa el superusuario en Compose (DB-001); en `develop` el rol `bdv_app` limita DDL y tablas de `public` solo en el Compose de desarrollo. La cobertura de pruebas de aislamiento es parcial (QA-002).
