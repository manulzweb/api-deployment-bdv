# Matriz de cumplimiento OWASP ASVS

> **CONFIDENCIAL: USO INTERNO DEL EQUIPO AUTORIZADO.** Evaluación parcial y estática contra requisitos ASVS; incluye incumplimientos sin corregir. **No publicar en repositorio público.** No contiene secretos ni datos personales.

Fecha: 2026-12-21. Ramas: `main` @ `4c8631c` y `develop` @ `f967dee`.

## 1. Advertencias de uso (leer primero)

1. **Esto no es una certificación ni una verificación ASVS formal.** Es una evaluación estática de solo lectura, con evidencia de código, configuración y lectura de pruebas (no ejecutadas), sobre un **subconjunto** de requisitos de los capítulos relevantes. No se declara "ASVS nivel 2 cumplido" ni se calcula un porcentaje global.
2. **Objetivo**: nivel 2 de ASVS (aplicaciones con datos sensibles y personales, incluyendo posibles menores y datos de salud). Los requisitos de nivel 1 y 2 se tratan juntos; el nivel 3 queda fuera.
3. **Versión y numeración**: ASVS 4.0.3. La numeración y el texto de cada requisito provienen del conocimiento del revisor y **no se contrastaron con la fuente oficial en esta sesión** (sin verificación en línea): antes de usar la matriz como evidencia formal debe cotejarse requisito por requisito. Los textos de la columna "Requisito" son resúmenes, no citas.
4. **ASVS 5.0**: los capítulos y la numeración cambiaron. En la sección 4 se da solo una correspondencia por capítulo y tema, no por requisito.
5. Todo comportamiento que depende de una librería no leída (better-auth, csrf-csrf, `@nestjs/throttler`, `@prisma/adapter-pg`, etc.) o del despliegue real se marca **No verificado**.
6. El estado de `develop` se evalúa sobre el código de `f967dee`, no sobre un despliegue.

## 2. Estados

| Estado            | Definición                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| **Cumple**        | La evidencia estática del commit auditado satisface el requisito. No implica que haya sido probado en ejecución |
| **Parcial**       | Se cumple en una parte de las rutas, de los datos o con excepciones identificadas                               |
| **No cumple**     | La evidencia muestra que el control no existe o no satisface el requisito                                       |
| **No verificado** | No se pudo determinar (librería no leída, producción, falta de acceso)                                          |
| **N/A**           | El requisito no aplica (por ejemplo, no hay SOAP ni GraphQL; `main` no almacena archivos)                       |

Las referencias de evidencia usan los IDs originales de los agentes (`ID-`, `API-`, `DB-`, `BL-`, `DO-`, `LG-`, `PV-`, `QA-`, `DV-`, `DX-`, `DP-`) y los controles C1 a C20 de `identity.md`.

## 3. Matriz por capítulo

### V1 Arquitectura, diseño y modelado de amenazas

| Requisito (resumen)                                                  | `main`        | `develop`     | Evidencia                                                                                                                                                                    |
| -------------------------------------------------------------------- | ------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.2 Modelado de amenazas                                           | Parcial       | Parcial       | Existen `specs/security.md` y, en `develop`, `docs/security-audit/2026-12-22/*` del equipo (su calidad no se evaluó); este conjunto añade [threat-model.md](threat-model.md) |
| 1.2.1 Cuentas de bajo privilegio para los componentes                | Parcial       | Parcial       | Contenedor `runtime` con `USER node`; BD: superusuario en `main` (DB-001, DO-006); `bdv_app` en `develop` solo en Compose de desarrollo (DX-016). Producción: No verificado  |
| 1.4.1 Puntos de aplicación de control de acceso en capa de confianza | Cumple        | Cumple        | Guards globales y capas 5 y 6; deny-by-default (C7 a C10)                                                                                                                    |
| 1.4.5 Control de acceso por atributo o función, no solo por rol      | Cumple        | Cumple        | Permisos por función más alcance por IES o estudiante (`AccessPolicy`)                                                                                                       |
| 1.8.1 Datos sensibles identificados y clasificados con controles     | No cumple     | No cumple     | Sin clasificación en el sistema; el inventario de datos lo elaboró la auditoría (`develop-privacy.md`)                                                                       |
| 1.14.1 Segregación de componentes de distinto nivel de confianza     | No verificado | No verificado | Aislamiento de red de producción no inspeccionable; en Compose, `backend` interna                                                                                            |

### V2 Autenticación

| Requisito (resumen)                                                              | `main`    | `develop` | Evidencia                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------- | --------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1.1 Longitud mínima de contraseña de 12 caracteres                             | No cumple | No cumple | Mínimo de 8 (default de better-auth) a 128; ID-005, API-003; hallazgo F-069                                                                                                                                                                         |
| 2.1.2 Contraseñas de al menos 64 caracteres permitidas, máximo 128               | Cumple    | Cumple    | Máximo 128; el esquema Nest no limita la longitud superior y da error engañoso (API-003)                                                                                                                                                            |
| 2.1.5 El usuario puede cambiar su contraseña con la actual                       | Parcial   | Parcial   | Solo la ruta nativa `/api/auth/change-password`; sin ruta Nest ni política (ID-002, ID-005)                                                                                                                                                         |
| 2.1.7 Comprobación contra contraseñas filtradas                                  | No cumple | No cumple | No se halló ningún control; hallazgo F-069                                                                                                                                                                                                          |
| 2.1.9 Sin reglas de composición                                                  | No cumple | No cumple | Hay regla de composición (mayúscula, minúscula, dígito, símbolo) en la ruta Nest e inconsistente con la nativa (API-003); hallazgo F-069                                                                                                            |
| 2.2.1 Anti-automatización efectiva contra fuerza bruta y relleno de credenciales | No cumple | Parcial   | `main`: solo 100 req/s por IP, en memoria (ID-001, API-001, LG-011). `develop`: `LoginThrottle` por correo e IP; residuales DX-001, DX-007, DX-013. Coherente con F-007: Mitigado en código, no verificado en producción (sin prueba e2e ejecutada) |
| 2.2.3 Notificación segura al usuario tras cambios de credenciales o correo       | No cumple | No cumple | `onPasswordReset` solo audita; el cambio de correo por operador no avisa al anterior (ID-003, DV-003)                                                                                                                                               |
| 2.3.1 Secretos iniciales de activación aleatorios y de vida corta                | Parcial   | Parcial   | Token de 24 caracteres CSPRNG, uso único; invitación de 48 h (ID-012)                                                                                                                                                                               |
| 2.5.2 Sin pistas de contraseña ni preguntas de conocimiento                      | Cumple    | Cumple    | No existen                                                                                                                                                                                                                                          |
| 2.5.3 La recuperación no revela la contraseña actual                             | Cumple    | Cumple    | Respuesta uniforme y reset con nueva contraseña (C11, C12)                                                                                                                                                                                          |
| 2.5.4 Sin cuentas compartidas o por defecto                                      | Parcial   | Parcial   | Seed crea `admin@example.com` y `supervisor@example.com` con contraseña compartida; se niega fuera de `development` y `test` (ID-015, DB-015)                                                                                                       |
| 2.10.4 Secretos y contraseñas fuera del código y del repositorio                 | Cumple    | Parcial   | `main`: `.env.example` sin valores. `develop`: `.env.example` con valores de desarrollo declarados públicos y rechazados solo con `NODE_ENV=production`; historial con valores "listos para usar" (DO-013)                                          |

### V3 Gestión de sesión

| Requisito (resumen)                                                                     | `main`        | `develop`     | Evidencia                                                                                                                                                                   |
| --------------------------------------------------------------------------------------- | ------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1.1 El token de sesión no viaja en la URL                                             | Cumple        | Cumple        | Cookie y `Authorization`; los tokens de enlace (un uso) sí van en la query (PV-007)                                                                                         |
| 3.2.1 Nuevo token de sesión al autenticar                                               | No verificado | No verificado | Comportamiento de better-auth no leído                                                                                                                                      |
| 3.2.2 Entropía del token de sesión                                                      | No verificado | No verificado | Idem                                                                                                                                                                        |
| 3.2.3 Cookie `HttpOnly` para el token de sesión                                         | No verificado | No verificado | Default de la librería, no fijado en el repositorio (ID-007)                                                                                                                |
| 3.3.1 El cierre de sesión invalida la sesión en el servidor                             | Cumple        | Cumple        | `signOut`; sesión validada en BD en cada petición; prueba de logout (C5)                                                                                                    |
| 3.3.2 Reautenticación y expiración (nivel 2: 12 h absolutas o 30 min de inactividad)    | No verificado | No verificado | 7 días deslizantes por defecto de la librería, sin timeout absoluto ni de inactividad configurados (ID-007); el valor real de better-auth no se leyó: F-015 está Potencial  |
| 3.3.3 Cierre de otras sesiones tras cambiar credenciales                                | No cumple     | Parcial       | `main`: sin revocación al reset (ID-002). `develop`: sí al reset; `change-password` depende de `revokeOtherSessions` del cliente (F-013: Mitigado parcialmente, solo reset) |
| 3.3.4 El usuario puede ver y cerrar sus sesiones                                        | Parcial       | Parcial       | Solo rutas nativas (`list-sessions`, `revoke-*`); sin auditoría (ID-006)                                                                                                    |
| 3.4.1 a 3.4.4 Atributos de cookie (`Secure`, `HttpOnly`, `SameSite`, prefijo `__Host-`) | Parcial       | Parcial       | Cookies CSRF con `__Host-`, `secure` y `sameSite=lax` en producción (C16); cookie de sesión depende de defaults no fijados (ID-007, API-016)                                |
| 3.5.2 Tokens de sesión, no secretos estáticos de API                                    | Cumple        | Cumple        | Cookie de sesión y JWT de 10 min                                                                                                                                            |
| 3.5.3 Tokens sin estado firmados y protegidos                                           | Cumple        | Cumple        | EdDSA único; `alg: none`, HS256 con clave pública y clave ajena rechazados (prueba) (C3)                                                                                    |
| 3.7.1 Reautenticación antes de transacciones sensibles                                  | Parcial       | Parcial       | Cambio de correo de acceso por operador sin verificación (ID-003); cambios de usuario con motivo y auditoría                                                                |

### V4 Control de acceso

| Requisito (resumen)                                                           | `main`    | `develop` | Evidencia                                                                                                                                        |
| ----------------------------------------------------------------------------- | --------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 4.1.1 Control aplicado en una capa de servicio de confianza                   | Cumple    | Cumple    | Guards y servicios; rol y alcance desde BD (C4, C8)                                                                                              |
| 4.1.2 Atributos de usuario y permisos no manipulables por el usuario          | Cumple    | Cumple    | `input: false` en `role`, `status`, `iesId`, `studentId`; prueba de 400 (C2)                                                                     |
| 4.1.3 Mínimo privilegio                                                       | Parcial   | Parcial   | Segregación de funciones débil: ID-011, DV-002, DV-006, DV-013, DV-016, BL-006                                                                   |
| 4.1.5 Los controles de acceso fallan de forma segura                          | Cumple    | Cumple    | Ruta sin decorador responde 403; alcance incompleto responde 401 (C7, C10)                                                                       |
| 4.2.1 Datos y APIs protegidos contra acceso directo a objetos de otros (IDOR) | Parcial   | Parcial   | 404 fuera de alcance y filtros; oráculos de existencia (API-009, API-010, PV-001); pruebas de aislamiento limitadas (QA-002); sin RLS (DB-002)   |
| 4.2.2 Protección CSRF suficiente                                              | Cumple    | Cumple    | Doble envío firmado en rutas Nest que escriben (prueba); omitido en auth y `/api/auth/*`, mitigado por SameSite, CORS y Bearer (ID-013, API-016) |
| 4.3.1 MFA en interfaces administrativas                                       | No cumple | No cumple | Sin MFA ni SSO (ID-004)                                                                                                                          |
| 4.3.2 Sin listado de directorios ni metadatos expuestos                       | Cumple    | Cumple    | Sin servicio de estáticos; `/storage` responde 404 (prueba de evidencias)                                                                        |

### V5 Validación, saneamiento y codificación

| Requisito (resumen)                                       | `main`  | `develop` | Evidencia                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------- | ------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5.1.3 Validación positiva de toda la entrada              | Cumple  | Cumple    | Zod en parámetros, cuerpo y query; `strictObject`                                                                                                                                                                                                                                         |
| 5.1.4 Datos estructurados fuertemente tipados y validados | Parcial | Parcial   | `loginSchema` no estricto; `website` acepta cualquier esquema de URL (API-008); identificadores y `page` sin máximo (API-014)                                                                                                                                                             |
| 5.1.5 Redirecciones solo a destinos permitidos            | Cumple  | Cumple    | No hay `res.redirect`                                                                                                                                                                                                                                                                     |
| 5.2.6 Protección contra SSRF                              | Cumple  | Cumple    | Sin `fetch`, `axios` ni `http.request` en `src`                                                                                                                                                                                                                                           |
| 5.3.3 Codificación de salida según contexto (XSS)         | Parcial | Parcial   | Correos con `escapeHtml` y `encodeURI`; `website` Potencial en el consumidor (API-008); API JSON sin renderizado                                                                                                                                                                          |
| 5.3.4 Consultas parametrizadas                            | Cumple  | Cumple    | `Prisma.sql`; en `main` un único `Prisma.raw` con identificador validado por regex y CHECK; en `develop` 17 usos de `Prisma.raw` en 11 archivos, todos con nombre de esquema validado (`^ies_[a-z0-9_]{2,40}$`, CHECK en BD) o nombres de columna constantes; `$queryRawUnsafe` no se usa |
| 5.3.8 Sin inyección de comandos del sistema               | Cumple  | Cumple    | `execFileSync` con argumentos fijos solo en scripts                                                                                                                                                                                                                                       |
| 5.5.1 Deserialización de datos no confiables segura       | Cumple  | Parcial   | `develop`: `node:v8.deserialize` de bytes de Redis sin firma (DX-010)                                                                                                                                                                                                                     |

### V6 Criptografía en reposo

| Requisito (resumen)                                     | `main`        | `develop`     | Evidencia                                                                                                                                                             |
| ------------------------------------------------------- | ------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6.1.1 Datos privados regulados cifrados en reposo       | No verificado | No verificado | Sin cifrado de columna ni de archivos a nivel de aplicación (F-033, parte B); el cifrado de volumen/BD y de backups es No verificado (F-033, parte A; F-055) (DP-006) |
| 6.2.1 Algoritmos y modos aprobados                      | Parcial       | Parcial       | EdDSA y HMAC verificados; hash de contraseña (scrypt por defecto de better-auth) No verificado en runtime (ID-016)                                                    |
| 6.3.1 Valores aleatorios con generador seguro           | Cumple        | Cumple        | `randomUUID`, `generateId` de better-auth (CSPRNG según agente; librería no leída)                                                                                    |
| 6.4.1 Gestión segura de secretos (bóveda o equivalente) | No cumple     | No cumple     | Secretos en variables de entorno y `docker inspect` (DX-016); producción No verificada; sin procedimiento de rotación de secretos (F-070)                             |

### V7 Gestión de errores y registro

| Requisito (resumen)                                                                 | `main`    | `develop` | Evidencia                                                                                                                        |
| ----------------------------------------------------------------------------------- | --------- | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 7.1.1 Sin credenciales ni datos de pago en registros                                | Cumple    | Cumple    | `describeError` redacta correo, URL y token; `sanitizeAuditValue` redacta credenciales; HMAC en claves de login (`develop`)      |
| 7.1.2 Sin otros datos sensibles en registros (según normativa de privacidad)        | No cumple | No cumple | PII y texto libre en la bitácora inmutable (DB-006, LG-005, DP-003, DP-004); logs por errores no controlados (LG-008, Potencial) |
| 7.1.3 Eventos de seguridad registrados (autenticación, fallos de control de acceso) | No cumple | Parcial   | `main`: sin eventos (ID-006, LG-002). `develop`: `warn` de login con HMAC, sin 401/403 ni auditoría persistente                  |
| 7.1.4 Metadatos suficientes (quién, qué, cuándo, desde dónde)                       | Parcial   | Parcial   | Sin IP en servicios (DB-005, LG-003, DV-012); sin `request_id` (LG-004)                                                          |
| 7.2.1 Todas las decisiones de autenticación registradas                             | No cumple | Parcial   | Ver 7.1.3                                                                                                                        |
| 7.2.2 Todas las decisiones de control de acceso registradas                         | No cumple | No cumple | Sin registro de 401/403 ni de lecturas (LG-007, DP-001)                                                                          |
| 7.3.3 Registros protegidos contra acceso y modificación no autorizados              | Parcial   | Parcial   | `audit_logs` de solo inserción por trigger, eludible por el dueño de la tabla (DB-003, DX-016)                                   |
| 7.3.4 Fuente de tiempo y zona horaria consistentes                                  | Parcial   | Parcial   | `created_at` sin zona horaria con dos orígenes de valor (DB-007)                                                                 |
| 7.4.1 Mensaje genérico ante errores inesperados                                     | Cumple    | Cumple    | Sin pila ni mensajes internos hacia el cliente                                                                                   |
| 7.4.3 Manejador global de excepciones de último recurso                             | Parcial   | Parcial   | Sin exception filter global propio (LG-008, DP-017)                                                                              |

### V8 Protección de datos

| Requisito (resumen)                                                       | `main`    | `develop` | Evidencia                                                                                                            |
| ------------------------------------------------------------------------- | --------- | --------- | -------------------------------------------------------------------------------------------------------------------- |
| 8.1.1 Datos sensibles no almacenados en caché de componentes del servidor | Cumple    | Parcial   | `develop`: Redis guarda `AuthUser` y claves de dashboard (DP-012)                                                    |
| 8.2.1 Cabeceras anti-caché para datos sensibles                           | No cumple | Parcial   | `main`: solo `/csrf-token` (API-013). `develop`: descargas con `no-store`; JSON sin la cabecera                      |
| 8.3.1 Datos sensibles en cuerpo o cabeceras, no en la URL                 | Parcial   | Parcial   | Documento de identidad en la query de exportes de autorreporte (DP-004); tokens de enlace en query (PV-007)          |
| 8.3.2 El titular puede exportar o suprimir sus datos                      | No cumple | No cumple | Sin supresión, anonimización ni exportación (PV-003, DP-010)                                                         |
| 8.3.3 Aviso claro y consentimiento sobre el uso de datos personales       | No cumple | No cumple | Sin registro de autorización, finalidad ni representante legal (PV-002, DP-002)                                      |
| 8.3.4 Datos sensibles identificados y con controles definidos             | Parcial   | Parcial   | Ver 1.8.1; mappers con lista blanca (PV-004)                                                                         |
| 8.3.5 El acceso a datos sensibles se audita                               | No cumple | No cumple | Lecturas sin auditoría salvo descarga de evidencias y exporte de autorreportes en `develop` (LG-007, DP-001, DV-010) |
| 8.3.7 Información sensible cifrada con algoritmos aprobados               | No cumple | No cumple | DP-006                                                                                                               |
| 8.3.8 Retención por clasificación de datos                                | No cumple | No cumple | Sin política de retención (PV-003, DP-010, DB-014)                                                                   |

### V9 Comunicaciones

| Requisito (resumen)                                  | `main`        | `develop`     | Evidencia                                                                                                                                                    |
| ---------------------------------------------------- | ------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 9.1.1 TLS para toda conectividad con clientes        | No verificado | No verificado | Terminación TLS en proxy no inspeccionable; HSTS solo en producción (API-007)                                                                                |
| 9.1.2 Configuración TLS robusta                      | No verificado | No verificado | Idem                                                                                                                                                         |
| 9.2.1 Conexiones de servidor con TLS (BD, servicios) | No verificado | No verificado | PostgreSQL sin `sslmode` en el código (DB-009) y TLS de producción No verificado (F-055); Redis sin TLS, aceptado (DX-010); SMTP con TLS mínimo 1.2 según DO |

### V10 Código malicioso y cadena de suministro

| Requisito (resumen)                                                   | `main`        | `develop`     | Evidencia                                                                                               |
| --------------------------------------------------------------------- | ------------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| 10.3.2 Protecciones de integridad (firma, integridad de dependencias) | Parcial       | Parcial       | Lockfile v3 con `integrity`; sin firma, procedencia ni SBOM (DO-012); acciones por tag mutable (DO-004) |
| 10.2.1 Revisión de código para puertas traseras                       | No verificado | No verificado | Sin revisión por pares verificable (DO-002)                                                             |

### V11 Lógica de negocio

| Requisito (resumen)                                                         | `main`    | `develop` | Evidencia                                                                                                                         |
| --------------------------------------------------------------------------- | --------- | --------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 11.1.1 Los pasos del flujo se procesan en orden, sin saltos                 | Parcial   | Parcial   | Cierre por IES exige solicitud (control); BL-001 (reapertura), BL-002, DV-002, DV-005                                             |
| 11.1.3 Límites de negocio por usuario                                       | No cumple | No cumple | Importación de hasta 1000 correos sin cuota (API-012, BL-010); subidas sin cuota (DX-004)                                         |
| 11.1.4 Anti-automatización contra uso excesivo                              | Parcial   | Parcial   | Throttle global; recuperación 3/min y 5/min; sin límites específicos de negocio                                                   |
| 11.1.5 Límites y validación de lógica de negocio frente a riesgos probables | Parcial   | Parcial   | DV-001 (horas autoreportadas), DV-006, DV-013, BL-006                                                                             |
| 11.1.6 Defensas contra TOCTOU y condiciones de carrera                      | Parcial   | Parcial   | CAS en beneficiarios, planes y alertas; faltan en periodos, cierre por IES, asignaciones (BL-002, DB-013, DV-004, DV-017, DV-022) |
| 11.1.7 Monitoreo de eventos o actividad inusual                             | No cumple | No cumple | Sin alertas ni métricas (LG-009, DX-011)                                                                                          |
| 11.1.8 Alertas configurables ante ataques automatizados                     | No cumple | No cumple | Idem                                                                                                                              |

### V12 Archivos y recursos

| Requisito (resumen)                                                          | `main` | `develop` | Evidencia                                                                                                                 |
| ---------------------------------------------------------------------------- | ------ | --------- | ------------------------------------------------------------------------------------------------------------------------- |
| 12.1.1 Tamaño de archivo limitado para no llenar el almacenamiento           | Cumple | Parcial   | `main`: 2 MiB. `develop`: 10 MiB por archivo, sin cuota total (DX-004)                                                    |
| 12.1.2 Protección contra bombas de compresión                                | Cumple | Parcial   | `main`: 8 MiB descomprimidos medidos en vivo. `develop`: DOCX por heurística (DX-003)                                     |
| 12.1.3 Límite de entradas en archivos comprimidos                            | Cumple | Cumple    | 256 entradas                                                                                                              |
| 12.2.1 Tipo de archivo validado por contenido                                | Cumple | Parcial   | `main`: firma ZIP y estructura XLSX. `develop`: PNG y JPEG solo por cabecera; PDF con omisión del filtro (DX-002, DX-003) |
| 12.3.1 El nombre original no se usa en rutas de archivo                      | Cumple | Cumple    | `uuid.ext`; `originalname` nunca como ruta                                                                                |
| 12.4.1 Archivos no confiables fuera del directorio web, con permisos mínimos | N/A    | Cumple    | Volumen con modos 0600 y 0700, `wx`, `O_NOFOLLOW`; sin servicio de estáticos                                              |
| 12.4.2 Archivos no confiables analizados con antivirus                       | N/A    | No cumple | ClamAV retirado en `83cf1be` (DX-003)                                                                                     |
| 12.5.2 Peticiones directas a archivos no se ejecutan como contenido          | N/A    | Cumple    | `attachment`, `nosniff`, CSP `sandbox`, `Content-Type` por extensión almacenada                                           |

### V13 API y servicios web

| Requisito (resumen)                                           | `main`  | `develop` | Evidencia                                                                                                   |
| ------------------------------------------------------------- | ------- | --------- | ----------------------------------------------------------------------------------------------------------- |
| 13.1.3 Las URL de la API no exponen información sensible      | Parcial | Parcial   | DP-004 (documento en query)                                                                                 |
| 13.1.4 Decisiones de autorización a nivel de URI y de recurso | Cumple  | Cumple    | Permiso por ruta y alcance por recurso                                                                      |
| 13.1.5 Se rechazan tipos de contenido inesperados             | Parcial | Parcial   | `main`: `urlencoded` aceptado en rutas públicas (API-016). `develop`: login solo JSON; otros no verificados |
| 13.2.1 Solo métodos HTTP definidos habilitados                | Cumple  | Cumple    | Rutas explícitas; sin `DELETE`                                                                              |
| 13.2.2 Validación de esquema JSON                             | Cumple  | Cumple    | Zod                                                                                                         |
| 13.2.3 REST con cookies protegido contra CSRF                 | Cumple  | Cumple    | Doble envío firmado; rutas de sesión mitigadas (ID-013)                                                     |
| 13.3.x SOAP, 13.4.x GraphQL                                   | N/A     | N/A       | No existen                                                                                                  |

### V14 Configuración

| Requisito (resumen)                                                                | `main`        | `develop` | Evidencia                                                                                                                     |
| ---------------------------------------------------------------------------------- | ------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 14.1.1 Construcción y despliegue seguros, repetibles y automatizados               | Parcial       | Parcial   | Workflows definidos pero inoperantes por facturación (DO-001); imágenes por tag; `apk upgrade` no reproducible (DX-016)       |
| 14.1.3 Configuración del servidor endurecida                                       | Parcial       | Parcial   | Compose de desarrollo sin `read_only`, `cap_drop` ni `no-new-privileges` (DO-014, DX-016); producción No verificado           |
| 14.2.1 Componentes actualizados con gestión de vulnerabilidades en la construcción | No cumple     | Parcial   | `main`: 16 avisos (6 de producción), sin Dependabot, CI inoperante (DO-003, DO-009). `develop`: 2 high no aplicables (DO-009) |
| 14.2.2 Sin funcionalidades ni componentes innecesarios                             | Parcial       | Parcial   | `@fastify/static` sin uso, Redis sin uso en `main` (API-017); `prisma` y `mysql2` en `runtime` (DO-010)                       |
| 14.2.4 Componentes de repositorios de confianza con integridad                     | Parcial       | Parcial   | npm con integridad; acciones por tag (DO-004)                                                                                 |
| 14.2.5 SBOM mantenido                                                              | No cumple     | No cumple | DO-012                                                                                                                        |
| 14.3.2 Modos de depuración desactivados en producción                              | Parcial       | Parcial   | Condicionado a `NODE_ENV === 'production'`; fail-open (API-007, DO-005, DX-008)                                               |
| 14.4.3 Política CSP                                                                | Cumple        | Cumple    | Helmet con CSP siempre activa                                                                                                 |
| 14.4.4 `X-Content-Type-Options: nosniff`                                           | No verificado | Cumple    | `develop`: `nosniff` explícito en descargas. `main`: por defecto de Helmet, no verificado en ejecución                        |
| 14.4.5 HSTS                                                                        | Parcial       | Parcial   | Solo en producción (API-007)                                                                                                  |
| 14.5.3 CORS con lista de orígenes estricta                                         | Parcial       | Parcial   | Lista exacta con credenciales en producción; en no producción `localhost:*` (ID-010, API-007)                                 |
| 14.5.4 Cabeceras añadidas por proxy de confianza validadas                         | Parcial       | Parcial   | `TRUST_PROXY_HOPS` por defecto 0 sin validación en producción (API-005, DO-008, DX-001)                                       |

## 4. Correspondencia con capítulos de ASVS 5.0 (por tema, no por requisito)

La numeración de requisitos de ASVS 5.0 no coincide con la 4.0.3. La correspondencia de capítulos es orientativa y no se contrastó con la fuente oficial.

| Tema                                        | ASVS 4.0.3 (esta matriz) | ASVS 5.0 (capítulo aproximado)          |
| ------------------------------------------- | ------------------------ | --------------------------------------- |
| Codificación y saneamiento, XSS e inyección | V5                       | V1 Encoding and Sanitization            |
| Validación y lógica de negocio              | V5, V11                  | V2 Validation and Business Logic        |
| Seguridad del frontend                      | (no evaluado)            | V3 Web Frontend Security                |
| API y servicios web                         | V13                      | V4 API and Web Service                  |
| Archivos                                    | V12                      | V5 File Handling                        |
| Autenticación                               | V2                       | V6 Authentication                       |
| Gestión de sesión                           | V3                       | V7 Session Management                   |
| Autorización                                | V4                       | V8 Authorization                        |
| Tokens autocontenidos (JWT)                 | V3.5                     | V9 Self-contained Tokens                |
| Criptografía                                | V6                       | V11 Cryptography                        |
| Comunicación segura                         | V9                       | V12 Secure Communication                |
| Configuración y cadena de suministro        | V10, V14                 | V13 Configuration                       |
| Protección de datos y privacidad            | V8                       | V14 Data Protection                     |
| Registro y manejo de errores                | V7                       | V16 Security Logging and Error Handling |
| Arquitectura y codificación segura          | V1                       | V15 Secure Coding and Architecture      |

## 5. Lectura de la matriz

El conteo exacto por estado está en la sección 6. Lo que importa para la priorización:

- **Brechas estructurales en ambas ramas**: MFA (4.3.1), política y longitud de contraseña (2.1.1, 2.1.7, 2.1.9), duración de sesión (3.3.2), registro de eventos de seguridad y lecturas sensibles (7.1.3, 7.2.2, 8.3.5), protección de datos personales y sensibles (6.1.1, 8.3.2, 8.3.3, 8.3.7, 8.3.8), TLS hacia la BD (9.2.1), límites de negocio (11.1.3), gestión de secretos (6.4.1).
- **Mejoras reales en `develop`** frente a `main`: anti-automatización de login (2.2.1), revocación de sesiones en el reset (3.3.3), controles de archivos (12.x), `/health/ready`, rol de BD sin superusuario en Compose.
- **Fuertes en ambas ramas**: control de acceso en capa de servicio y deny-by-default (4.1.x), validación y consultas parametrizadas (5.1.3, 5.3.4), tokens firmados (3.5.3), CSRF (4.2.2, 13.2.3), importador XLSX (12.1.x), control de rutas de almacenamiento.
- Todo lo marcado No verificado requiere ejecución o acceso al despliegue; ver [audit-coverage.md](audit-coverage.md).

## 6. Conteo por estado

El denominador es el número de filas de requisitos de la sección 3 de esta matriz (un subconjunto elegido de ASVS, no el total de requisitos del estándar). Las filas con varios requisitos (por ejemplo, 3.4.1 a 3.4.4 y 13.3.x) cuentan como una. No se debe interpretar como porcentaje de cumplimiento del estándar.

Filas evaluadas: 108.

| Estado        | main | develop |
| ------------- | ---- | ------- |
| Cumple        | 35   | 32      |
| Parcial       | 34   | 46      |
| No cumple     | 24   | 19      |
| No verificado | 11   | 10      |
| N/A           | 4    | 1       |
