# Diagramas de flujo de datos

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Describe flujos de datos personales y sus controles y carencias. **No publicar en repositorio público.** No contiene secretos ni datos personales.

Fecha: 2026-12-21. Ramas: `main` @ `4c8631c` y `develop` @ `f967dee`. Cada flujo indica qué rama lo tiene. Los diagramas resumen el comportamiento leído en el código; no se verificaron en ejecución. Límites de confianza en [trust-boundaries.md](trust-boundaries.md); amenazas en [../threat-model.md](../threat-model.md).

## 1. Autenticación, sesión y JWT

```mermaid
sequenceDiagram
  autonumber
  participant B as "Navegador"
  participant N as "Nest: AuthController"
  participant BA as "Better Auth (nativo)"
  participant DB as "PostgreSQL public"
  participant R as "Redis (solo develop)"

  B->>N: "POST /api/v1/auth/login (correo, contrasena)"
  Note over N,R: "develop: LoginThrottle (correo, IP) antes de autenticar"
  N->>BA: "signInEmail"
  BA->>DB: "Lee usuario y cuenta, verifica hash"
  BA->>DB: "Crea sesion (hook: solo cuenta ACTIVE)"
  BA-->>B: "Set-Cookie de sesion (HttpOnly)"
  B->>BA: "GET /api/auth/token (cookie)"
  BA-->>B: "JWT EdDSA, 10 min, sin rol"
  B->>N: "Peticion con Authorization: Bearer"
  N->>N: "Verifica firma con JWKS"
  N->>DB: "Sesion vigente y usuario ACTIVE"
  Note over N,R: "develop: AuthUser en redis-cache, hasta 5 min si falla la invalidacion"
  N->>DB: "Rol, IES y studentId desde BD"
  N-->>B: "Respuesta (permiso y alcance aplicados)"
  B->>N: "POST /auth/logout"
  N->>BA: "signOut: borra sesion"
```

Controles: JWT sin rol, rol leído de BD en cada petición, rechazo de `alg: none` y de HS256 con clave pública. Debilidades: sesión de 7 días deslizantes (ID-007); sin MFA (ID-004); login `main` sin límite por cuenta (ID-001); rutas nativas paralelas (ID-005); `refresh` y `logout` sin CSRF (ID-013).

## 2. Recuperación de contraseña

```mermaid
sequenceDiagram
  autonumber
  participant B as "Navegador"
  participant N as "Nest (3/min y 5/min)"
  participant BA as "Better Auth"
  participant DB as "PostgreSQL"
  participant M as "SMTP"

  B->>N: "POST /auth/forgot-password (correo)"
  N-->>B: "200 uniforme, exista o no"
  N->>BA: "request-password-reset"
  BA->>DB: "Guarda token de un uso, 15 min"
  BA->>M: "Correo con enlace al frontend (token en query)"
  B->>N: "POST /auth/reset-password (token, nueva contrasena)"
  N->>N: "Politica de contrasena (Zod)"
  N->>BA: "reset-password"
  BA->>DB: "Cambia contrasena y consume token"
  Note over BA,DB: "develop: revoca todas las sesiones. main: no revoca (ID-002)"
```

Debilidades: la ruta nativa `/api/auth/reset-password` no aplica la política de Nest (ID-005, API-003); token en la URL (PV-007); el cambio de correo por operador permite tomar la cuenta del estudiante (ID-003, DV-003).

## 3. Importación de beneficiarios (XLSX)

```mermaid
flowchart LR
  OP["Operador o ADMIN"] -->|"multipart 2 MiB<br/>(CSRF + JWT)"| MU["multer en memoria<br/>1 archivo, 0 campos"]
  MU --> V1["Firma ZIP, 256 entradas,<br/>8 MiB descomprimidos,<br/>sin macros ni DOCTYPE"]
  V1 --> V2["Parser XLSX: 1000 filas,<br/>100 000 celdas, 50 columnas"]
  V2 --> V3["Zod por fila,<br/>reglas de negocio, duplicados"]
  V3 -->|"validate: devuelve errores y datos<br/>(sin auditoria)"| OP
  V3 -->|"import: transaccion"| DB[("PostgreSQL<br/>esquema de la IES")]
  DB --> AUD["audit_logs<br/>en la misma transaccion"]
  DB --> INV["Invitaciones por correo<br/>(hasta 1000, develop con Idempotency-Key)"]
  INV --> SMTP["SMTP"]
```

Debilidades: oráculo de existencia de documentos y correos en `validate` (PV-001, BL-005); hasta 1000 invitaciones por llamada (API-012, BL-010); `validate` sin rastro (API-010); en `develop` el semáforo de 8 es global (DX-005).

## 4. Subida y descarga de evidencias (`develop`)

```mermaid
flowchart TB
  U["Estudiante, operador o ADMIN"] -->|"POST multipart 10 MiB<br/>60/min por cuenta"| C["Controlador<br/>permiso evidence:upload"]
  C --> S["Alcance: beneficiario accesible<br/>(404 fuera de alcance)"]
  S --> F["Filtros: extension, MIME, contenido<br/>(PDF omitible: DX-002; PNG/JPEG solo cabecera)"]
  F --> H["SHA-256 y nombre uuid.ext"]
  H --> W["Escritura wx, O_NOFOLLOW,<br/>modo 0600 en volumen"]
  W --> DB[("Metadatos y auditoria<br/>en la misma transaccion")]
  DB -.->|"fallo: archivo huerfano"| W
  R["Descarga GET .../file"] --> S2["Mismo alcance y permiso"]
  S2 --> HV["Verifica hash al servir"]
  HV --> D["attachment, nosniff, no-store,<br/>CSP sandbox"]
  S2 --> A["Auditoria EVIDENCE_DOWNLOAD<br/>fail-closed"]
```

Debilidades: sin antimalware (DX-003); sin cuota por estudiante (DX-004); archivo completo en memoria (DV-019); sin retención ni borrado (DX-014); sin cifrado en reposo (DP-006).

## 5. Exportes de reportes (`develop`)

```mermaid
flowchart LR
  U["ADMIN, SUPERVISOR u operador<br/>(permiso export)"] -->|"POST /report-exports"| Q["Crea trabajo<br/>(1 activo por usuario)"]
  Q --> DB[("PostgreSQL: cola y resultado XLSX<br/>bytea, 24 h")]
  W["ReportExportWorker<br/>en cada replica"] --> DB
  W -->|"consulta por IES y rol"| DATA[("Datos de seguimiento, riesgo,<br/>autorreportes")]
  W --> X["XLSX con inlineStr<br/>y prefijo anti-formula"]
  X --> DB
  W --> SM["Aviso por correo"]
  U2["Propietario"] -->|"GET .../file"| DB
```

Debilidades: la descarga no se audita, solo la generación (DV-009, DP-007); documentos de identidad en consultas y bitácora (DP-004); el trabajo corre en el mismo proceso con el heap por defecto (DX-015); el alcance se fija al encolar (DV-008, DV-015).

## 6. Escritura de auditoría

```mermaid
flowchart TB
  S1["Servicio de dominio<br/>(beneficiarios, periodos, planes...)"] -->|"misma transaccion"| AL[("audit_logs<br/>trigger: solo INSERT")]
  S2["POST/PATCH /users<br/>(@Auditable)"] -->|"despues del commit,<br/>fail-open"| AL
  S3["Lecturas de datos personales"] -.->|"no se audita"| X["Sin rastro"]
  S4["Intentos de login y 401/403"] -.->|"main: ninguno<br/>develop: solo warn con HMAC"| X
  AL --> RD["GET /audit-entries<br/>(ADMIN)"]
```

Debilidades: bitácora eludible por el dueño de la tabla (DB-003, DX-016); sin IP ni `request_id` (LG-003, LG-004); PII y texto libre en valores (DB-006, LG-005, DP-003); una auditoría de `/users` fuera de la transacción (ID-014, DB-004, LG-001).

## 7. Aislamiento por IES (multi-inquilino)

```mermaid
flowchart LR
  REQ["Peticion autenticada"] --> SC["ScopeService:<br/>rol, IES, studentId"]
  SC --> SN["Schema ies_xxx<br/>(regex y CHECK)"]
  SN --> DB1[("Esquema ies_a")]
  SN --> DB2[("Esquema ies_b")]
  SC --> V["Vistas v_* UNION ALL<br/>en public (ADMIN y SUPERVISOR)"]
  V --> DB1
  V --> DB2
  DB1 --- PUB[("public: user, session,<br/>jwks, ies, audit_logs")]
  DB2 --- PUB
```

El aislamiento entre IES depende de la aplicación: pool único y sin RLS (DB-002); `main` usa el superusuario en Compose (DB-001); en `develop` el rol `bdv_app` limita DDL y tablas de `public` solo en el Compose de desarrollo. La cobertura de pruebas de aislamiento es parcial (QA-002).
