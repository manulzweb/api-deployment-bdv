# Diagrama: flujo de autorización

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Flujo reconstruido por lectura estática (el orden real de guards no se verificó en ejecución, sin `node_modules`).
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`.

## 1. Seis capas por petición

```mermaid
flowchart TD
  R[Peticion con Bearer JWT] --> L1{Firma EdDSA, iss, aud, exp, sub, sid}
  L1 -->|no| X401[401]
  L1 -->|si| L3{Sesion viva en BD o cache Redis en develop}
  L3 -->|no| X401
  L3 -->|si| L4{Usuario ACTIVE, rol valido, alcance completo}
  L4 -->|no| X401
  L4 -->|si| L5{Ruta con RequirePermission, Can.Anyone o Public}
  L5 -->|ninguno| X403[403 denegado por defecto]
  L5 -->|permiso| P{Rol tiene el permiso}
  P -->|no| X403
  P -->|si| L6{Alcance: canAccessIes o canAccessStudent}
  L6 -->|fuera de alcance| X404[404 sin revelar existencia]
  L6 -->|dentro| S[Servicio: reglas de negocio, transaccion, auditoria]
```

Observaciones:

- El JWT no lleva rol: el rol, estado e IES se leen de la base (o de la caché de `develop`, hasta 5 min en el caso degradado, DX-009).
- 404 en lugar de 403 fuera de alcance. Excepción **Confirmada** en `main`: `getAccessible` de beneficiarios devuelve mensajes distintos si el registro existe en otra IES o no existe (API-009).
- `develop`: `canAccessStudent` exige también la IES del estudiante.

## 2. Alcance por rol

```mermaid
flowchart LR
  A[ADMIN] --> G[GLOBAL]
  S[SUPERVISOR] --> G
  O[IES_OPERATOR] --> I[Su IES, obligatoria]
  E[STUDENT] --> T[Su studentId y su IES, obligatorios]
  I -.->|sin IES asignada| U401[401 fail closed]
  T -.->|sin ficha| U401
```

## 3. Dónde la autorización es débil (hallazgos)

```mermaid
flowchart TD
  OP[IES_OPERATOR students:manage] -->|cambia correo del estudiante| ID3[ID-003 DV-003 toma de cuenta]
  OP -->|WITHDRAWN BENEFIT_LOST main| BL6[BL-006]
  OP -->|GRADUATED develop| DV2[DV-002]
  OP -->|cierra alerta ALTO| DV13[DV-013]
  OP -->|evalua ajusta ejecuta promocion| DV6[DV-006]
  AD[ADMIN] -->|sube acepta aprueba evalua cierra| DV16[DV-016 sin cuatro ojos]
  AD -->|crea otro ADMIN| ID11[ID-011]
  SU[SUPERVISOR] -->|risk-explanations| DP5[DP-005 valores de bienestar]
  IESI[IES INACTIVE] -.->|no corta acceso| BL7[BL-007 ID-009]
```

Estado por rama de cada nodo en `../authorization.md`. Matriz completa de roles y permisos en la sección 1 de ese documento.
