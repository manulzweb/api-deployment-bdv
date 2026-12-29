# Diagrama: flujo de autorización

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Flujo reconstruido por lectura estática (el orden real de guards no se verificó en ejecución, sin `node_modules`).
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`.

## 1. Seis capas por petición

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

Observaciones:

- El JWT no lleva rol: el rol, estado e IES se leen de la base (o de la caché de `develop`, hasta 5 min en el caso degradado, DX-009).
- 404 en lugar de 403 fuera de alcance. Excepción **Confirmada** en `main`: `getAccessible` de beneficiarios devuelve mensajes distintos si el registro existe en otra IES o no existe (API-009).
- `develop`: `canAccessStudent` exige también la IES del estudiante.

## 2. Alcance por rol

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

## 3. Dónde la autorización es débil (hallazgos)

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

Estado por rama de cada nodo en `../authorization.md`. Matriz completa de roles y permisos en la sección 1 de ese documento.
