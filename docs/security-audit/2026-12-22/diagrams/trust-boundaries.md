# Diagrama de límites de confianza

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Muestra dónde se cruzan los límites de confianza y qué controles faltan. **No publicar en repositorio público.** No contiene secretos ni datos personales.

Fecha: 2026-12-21. Ramas: `main` @ `4c8631c` y `develop` @ `f967dee`. Basado en el código, `docker-compose*.yml`, `Dockerfile` y los borradores de los agentes. El entorno de producción real (Dokploy y Traefik según los agentes) **no se inspeccionó**: los elementos en trazo discontinuo son supuestos.

Los límites TB1 a TB10 son los definidos en [threat-model.md](../threat-model.md).

## 1. Vista general

```mermaid
flowchart TB
  subgraph Z0["Zona no confiable: Internet"]
    U1["Navegador del usuario<br/>(ADMIN, SUPERVISOR, OPERADOR, ESTUDIANTE)"]
    ATK["Atacante anónimo<br/>o cuenta comprometida"]
  end

  subgraph Z1["Zona semiconfiable: borde (no inspeccionado)"]
    PX["Proxy inverso y TLS<br/>(Traefik, supuesto)"]
  end

  subgraph Z2["Zona de aplicación: contenedor api (USER node)"]
    direction TB
    BA["Montaje nativo Better Auth<br/>/api/auth/* (antes de Nest)"]
    subgraph NEST["Pipeline de Nest (Express 5)"]
      direction TB
      L0["Helmet, CORS, cookies, JSON 100 kb,<br/>CSRF doble envio (excepto auth)"]
      L1["Guard: JWT EdDSA<br/>(capas 1 y 2)"]
      L2["Sesion en BD, usuario ACTIVE<br/>(capas 3 y 4)"]
      L3["Permiso del rol (capa 5)"]
      L4["Alcance IES o estudiante (capa 6)"]
      L5["Zod strictObject, servicios,<br/>auditoria en la transaccion"]
      L0 --> L1 --> L2 --> L3 --> L4 --> L5
    end
    WK["Workers en segundo plano<br/>(develop: riesgo, exportes, alertas)"]
  end

  subgraph Z3["Zona de datos: red interna backend"]
    PG[("PostgreSQL 16<br/>esquema public + ies_xxx<br/>sin RLS, pool unico de 10")]
    RC[("redis-cache (develop)<br/>allkeys-lfu")]
    RS[("redis-security (develop)<br/>noeviction, 128 MB")]
    VOL[/"Volumen de evidencias<br/>(develop, modo 0600/0700)"/]
  end

  subgraph Z4["Servicios externos"]
    SMTP["Servidor SMTP<br/>(invitaciones, recuperacion, avisos)"]
  end

  subgraph Z5["Cadena de suministro y despliegue"]
    GH["GitHub y GitHub Actions<br/>(CodeQL, Sonar, Trivy, Gitleaks)"]
    NPM["Registro npm<br/>(lockfile con integridad)"]
    IMG["Imagenes base por tag<br/>(sin digest)"]
  end

  U1 -- "TB1: HTTPS" --> PX
  ATK -. "ataques TB1" .-> PX
  PX -- "TB2: HTTP interno,<br/>cabecera de IP de confianza" --> BA
  PX -- "TB2" --> L0
  BA -- "TB4: Prisma SQL" --> PG
  L5 -- "TB4: Prisma SQL (adapter pg)" --> PG
  L2 -- "TB5: cache de usuario y sesion" --> RC
  BA -- "TB5: LoginThrottle, rate limit" --> RS
  L5 -- "TB5: throttler, idempotencia" --> RS
  L5 -- "TB6: archivos" --> VOL
  WK --> PG
  WK --> VOL
  L5 -- "TB7: correo saliente (TLS)" --> SMTP
  WK -- "TB7" --> SMTP
  GH -- "TB9: construccion y publicacion" --> IMG
  NPM -- "TB9: dependencias" --> IMG
  IMG -- "TB9: despliegue" --> Z2
```

Notas de lectura:

- **`main` no tiene** `redis-cache`, `redis-security` ni volumen de evidencias; en `main` el rate limit y el throttle son en memoria y el servicio `redis` de Compose no se usa (API-017).
- Better Auth se monta antes de Nest: sus rutas **no cruzan** `L0` a `L5` (API-002, ID-005).
- Dónde cae cada hallazgo importante se muestra en la sección 3.

## 2. Límites de confianza

| ID   | Frontera                                       | Qué cruza                                     | Controles existentes                                                                     | Controles ausentes o débiles                                                                         | Hallazgos                                       |
| ---- | ---------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| TB1  | Internet a proxy                               | Peticiones HTTP de cualquier origen           | HSTS en producción, CORS por lista exacta, Helmet                                        | Sin WAF ni límite de conexiones por IP verificable                                                   | API-007, DO-005                                 |
| TB2  | Proxy a API                                    | Peticiones reenviadas con IP del cliente      | `TRUST_PROXY_HOPS`; en `develop` la IP se fija en cabecera interna para Better Auth      | Valor por defecto 0: toda IP se vería como la del proxy y el límite sería global                     | API-005, DO-008, DX-001                         |
| TB3  | Navegador a identidad nativa                   | Login, reset, sesión                          | `disableSignUp`, hooks de cuenta ACTIVE, JWT de 10 min                                   | Sin MFA; rate limit nativo en memoria; política de contraseña no aplicada a rutas nativas            | ID-001, ID-004, ID-005, DX-007                  |
| TB4  | API a PostgreSQL                               | SQL y esquemas por IES                        | Consultas parametrizadas, esquema validado por regex y CHECK, bitácora de solo inserción | Sin RLS; sin TLS; un pool para todos los inquilinos; `main` con superusuario                         | DB-001, DB-002, DB-003, DB-009, DO-006          |
| TB5  | API a Redis (`develop`)                        | Caché de usuario, throttling, sesión de login | ACL, contraseñas, red interna, timeouts, claves con HMAC                                 | Respaldo en memoria si falla; deserialización v8 sin firma; sin TLS ni alertas                       | DX-007 a DX-012                                 |
| TB6  | API a almacenamiento (`develop`)               | Evidencias subidas por usuarios               | Rutas validadas, `wx`, `O_NOFOLLOW`, modos 0600 y 0700, SHA-256, descarga como adjunto   | Sin antimalware; omisión del filtro de PDF; sin cuota; sin cifrado                                   | DX-002, DX-003, DX-004, DP-006                  |
| TB7  | API a SMTP                                     | Correos con enlaces y datos mínimos           | TLS 1.2 mínimo, `escapeHtml`, enlaces del frontend configurado                           | Invitaciones masivas sin cuota; aviso con nombre de estudiante; sin reintento                        | API-012, DP-009, DV-014                         |
| TB8  | Usuario con rol bajo a datos de otro rol o IES | Lecturas y escrituras                         | Capas 5 y 6, 404 fuera de alcance, `answer-visibility`                                   | Segregación de funciones débil; oráculos de existencia; lecturas no auditadas                        | ID-011, DV-002, DV-013, DV-016, API-009, DP-001 |
| TB9  | Repositorio y CI a producción                  | Código, dependencias, imágenes                | Lockfile con integridad, CodeQL, Sonar, Trivy, Gitleaks, `--ignore-scripts`              | CI inoperante (facturación); acciones por tag; sin firma ni SBOM; sin protección de rama verificable | DO-001 a DO-004, DO-012                         |
| TB10 | Operación humana (scripts y credenciales)      | Migraciones, seed, secretos                   | Seed rechazado fuera de desarrollo; migrador de inquilinos con rol propio (`develop`)    | Migrador permanente con credenciales del dueño; secretos en el entorno del contenedor                | DX-016, DO-013, DB-015, ID-015                  |

## 3. Dónde se rompen los límites (vista de hallazgos)

```mermaid
flowchart LR
  subgraph B3["TB3 Identidad"]
    F1["ID-001 / API-001:<br/>login sin limite por cuenta (main)"]
    F2["ID-004: sin MFA"]
    F3["ID-005 / API-002:<br/>rutas nativas fuera del pipeline"]
    F4["ID-007: sesion de 7 dias<br/>sin timeout absoluto"]
  end
  subgraph B4["TB4 Base de datos"]
    F5["DB-002: sin RLS,<br/>aislamiento solo en la app"]
    F6["DB-001 / DO-006:<br/>superusuario en Compose (main)"]
    F7["DB-003 / DX-016:<br/>auditoria eludible por el dueño"]
  end
  subgraph B6["TB6 Archivos (develop)"]
    F8["DX-002: omision del filtro de PDF"]
    F9["DX-003: sin antimalware"]
  end
  subgraph B8["TB8 Autorizacion"]
    F10["DV-002 / BL-006:<br/>operador cierra beneficios"]
    F11["DV-016: un ADMIN completa<br/>todo el ciclo de condonacion"]
    F12["DP-005: supervisor ve bienestar<br/>via risk-explanations"]
  end
  subgraph B9["TB9 Cadena de suministro"]
    F13["DO-001: CI inoperante"]
    F14["DO-004: acciones por tag"]
  end
```

## 4. Qué NO está dibujado

- Frontend (SPA): fuera de alcance; solo se asume que usa cookie de sesión de Better Auth y un JWT en `Authorization`.
- Red real de producción, TLS del proxy, cifrado del volumen y las copias de seguridad: **No verificado**.
- Servicios de monitoreo, alertas y gestión de secretos: no existen en el repositorio (LG-009, DX-011).
