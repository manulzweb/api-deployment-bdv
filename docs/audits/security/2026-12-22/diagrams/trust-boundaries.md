# Diagrama de límites de confianza

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Muestra dónde se cruzan los límites de confianza y qué controles faltan. **No publicar en repositorio público.** No contiene secretos ni datos personales.

Fecha: 2026-12-21. Ramas: `main` @ `4c8631c` y `develop` @ `f967dee`. Basado en el código, `docker-compose*.yml`, `Dockerfile` y los borradores de los agentes. El entorno de producción real (Dokploy y Traefik según los agentes) **no se inspeccionó**: los elementos en trazo discontinuo son supuestos.

Los límites TB1 a TB10 son los definidos en [threat-model.md](../threat-model.md).

## 1. Vista general

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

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

_Diagrama retirado de esta copia. La versión original está en el historial de Git (`605cb1b`)._

## 4. Qué NO está dibujado

- Frontend (SPA): fuera de alcance; solo se asume que usa cookie de sesión de Better Auth y un JWT en `Authorization`.
- Red real de producción, TLS del proxy, cifrado del volumen y las copias de seguridad: **No verificado**.
- Servicios de monitoreo, alertas y gestión de secretos: no existen en el repositorio (LG-009, DX-011).
