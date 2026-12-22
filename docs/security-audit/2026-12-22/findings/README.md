# Hallazgos consolidados

> **CONFIDENCIAL.** Este documento describe debilidades de seguridad de un sistema en uso. NO debe publicarse en un repositorio público ni compartirse fuera del equipo autorizado.

Un archivo por hallazgo consolidado, en la carpeta de su severidad (`critical`, `high`, `medium`, `low`, `informational`; solo existen las carpetas con contenido: no hay hallazgos P0, por lo que no existe `critical/`). La severidad consolidada es la vigente en develop cuando el hallazgo sigue abierto, y la de main cuando ya está mitigado en develop (en ese caso el estado lo indica). Conteo real: 70 hallazgos consolidados: 62 a partir de 160 identificadores originales de los informes de los agentes y 8 (F-063 a F-070) añadidos por la revisión independiente. Los estados admiten "Mitigado parcialmente" (F-013).

### P1 - Alta (3)

| ID                     | Título                                                                                        | Main          | Develop       |
| ---------------------- | --------------------------------------------------------------------------------------------- | ------------- | ------------- |
| [F-001](high/F-001.md) | CI/CD inoperante: ningún control automático (CodeQL, Gitleaks, Trivy, tests, lint) se ejecuta | Confirmado    | Confirmado    |
| [F-002](high/F-002.md) | Protección de ramas, rulesets y CODEOWNERS no exigibles ni verificados                        | No verificado | No verificado |
| [F-007](high/F-007.md) | Login sin throttle dedicado ni bloqueo por cuenta (fuerza bruta y agotamiento de CPU)         | Confirmado    | Mitigado      |

### P2 - Media (14)

| ID                       | Título                                                                                                             | Main         | Develop                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------ | ---------------------------------- |
| [F-003](medium/F-003.md) | Sin Dependabot/Renovate y alertas de Dependabot deshabilitadas                                                     | Confirmado   | Confirmado                         |
| [F-008](medium/F-008.md) | `TRUST_PROXY_HOPS` por defecto 0 y sin validación en producción: cubo de IP único detrás del proxy                 | Potencial    | Confirmado                         |
| [F-010](medium/F-010.md) | Sin MFA para cuentas privilegiadas (ADMIN/SUPERVISOR con alcance global)                                           | Confirmado   | Confirmado                         |
| [F-012](medium/F-012.md) | Un operador de IES puede cambiar el correo de un estudiante y tomar su cuenta vía recuperación pública             | Confirmado   | Confirmado                         |
| [F-013](medium/F-013.md) | Reset/cambio de contraseña no revoca sesiones existentes                                                           | Confirmado   | Mitigado parcialmente (solo reset) |
| [F-024](medium/F-024.md) | Auditoría de la gestión de usuarios fuera de transacción y fail-open                                               | Confirmado   | Confirmado                         |
| [F-028](medium/F-028.md) | PII y texto libre de salud/seguimiento copiados a la bitácora inmutable                                            | Confirmado   | Confirmado                         |
| [F-029](medium/F-029.md) | Lecturas de datos personales y sensibles (bienestar, autorreportes, riesgo) sin auditoría de acceso                | Confirmado   | Confirmado                         |
| [F-031](medium/F-031.md) | Sin registro de autorización/finalidad ni tratamiento especial de datos sensibles y de posibles menores            | Potencial    | Confirmado                         |
| [F-033](medium/F-033.md) | Cifrado en reposo ausente para campos sensibles, evidencias y exportes                                             | Potencial    | Confirmado                         |
| [F-034](medium/F-034.md) | SUPERVISOR accede a valores de bienestar por risk-explanations, reportes y tendencia, contra la decisión de diseño | No aplicable | Confirmado                         |
| [F-042](medium/F-042.md) | Horas ejecutadas del plan de condonación autoreportadas, sin validación y sin posibilidad de corrección            | No aplicable | Confirmado                         |
| [F-046](medium/F-046.md) | Filtros de contenido activo de PDF y DOCX eludibles (PoC en PDF; DOCX reproducido a nivel de expresión regular)    | No aplicable | Confirmado                         |
| [F-048](medium/F-048.md) | Sin cuota de almacenamiento ni límites por subida: agotamiento de disco y de semáforos de subida                   | No aplicable | Confirmado                         |

### P3 - Baja (45)

| ID                    | Título                                                                                                                                                                             | Main          | Develop       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------- |
| [F-004](low/F-004.md) | GitHub Actions y contenedores de CI no fijados por SHA/digest                                                                                                                      | Confirmado    | Confirmado    |
| [F-005](low/F-005.md) | Sin SBOM, firma ni provenance; SonarQube y puertas de calidad no bloquean                                                                                                          | Confirmado    | Confirmado    |
| [F-006](low/F-006.md) | Dependencias con advisories en npm audit (main) y residual en develop                                                                                                              | Potencial     | Mitigado      |
| [F-009](low/F-009.md) | Bloqueo dirigido de cuentas: cualquiera puede bloquear 15 min a otro usuario (incluidos ADMIN)                                                                                     | No aplicable  | Confirmado    |
| [F-011](low/F-011.md) | Creación/ascenso de ADMIN sin segundo aprobador y concentración de funciones en ADMIN                                                                                              | Potencial     | Confirmado    |
| [F-014](low/F-014.md) | Rutas nativas de better-auth (`/api/auth/*`) fuera del pipeline Nest y política de contraseña evadible                                                                             | Confirmado    | Confirmado    |
| [F-015](low/F-015.md) | Parámetros de sesión implícitos y laxos (7 días deslizantes, sin tope absoluto ni de sesiones)                                                                                     | Potencial     | Potencial     |
| [F-016](low/F-016.md) | Eventos de autenticación sin auditoría persistente                                                                                                                                 | Confirmado    | Confirmado    |
| [F-017](low/F-017.md) | Oráculo de tiempo y acoso por correo en recuperación de contraseña                                                                                                                 | Potencial     | Potencial     |
| [F-018](low/F-018.md) | El estado de la IES (INACTIVE/DRAFT) no restringe a sus operadores, estudiantes ni altas                                                                                           | Confirmado    | Confirmado    |
| [F-019](low/F-019.md) | Controles de entorno fail-open: sin `NODE_ENV=production` se activa modo desarrollo (main: cualquier otro valor; develop: valor ausente)                                           | Confirmado    | Confirmado    |
| [F-020](low/F-020.md) | Credenciales de ejemplo, semilla de desarrollo y valores históricos en `.env.example`                                                                                              | Potencial     | Potencial     |
| [F-021](low/F-021.md) | Rol de base de datos con privilegios excesivos (superusuario en main; residuos en develop)                                                                                         | Confirmado    | Potencial     |
| [F-022](low/F-022.md) | Aislamiento entre IES (tenants) solo en la aplicación: sin RLS ni rol por tenant                                                                                                   | Potencial     | Potencial     |
| [F-023](low/F-023.md) | Inmutabilidad de `audit_logs` dependiente del rol de BD, sin hash-chain ni copia externa ni prueba del trigger                                                                     | Confirmado    | Potencial     |
| [F-025](low/F-025.md) | Brechas en pruebas de seguridad (interceptor de auditoría, `/audit-entries`, aislamiento, sesiones, concurrencia)                                                                  | Confirmado    | Confirmado    |
| [F-026](low/F-026.md) | Auditoría de servicios sin IP de origen, sin request id ni access log                                                                                                              | Confirmado    | Confirmado    |
| [F-027](low/F-027.md) | Posible PII en logs de aplicación: sin filtro global de excepciones                                                                                                                | Potencial     | Potencial     |
| [F-030](low/F-030.md) | La descarga de reportes exportados (PII masiva) no se audita                                                                                                                       | No aplicable  | Confirmado    |
| [F-032](low/F-032.md) | Sin mecanismos de supresión, rectificación ni retención para datos personales                                                                                                      | Confirmado    | Confirmado    |
| [F-035](low/F-035.md) | Minimización de PII: listados sin enmascarar, celdas pequeñas en dashboard, correos de alerta con nombre y evidencias sensibles                                                    | Confirmado    | Confirmado    |
| [F-036](low/F-036.md) | Oráculos de existencia entre IES: documento, correo y beneficiario (409/404 distintos, validación masiva)                                                                          | Confirmado    | Confirmado    |
| [F-037](low/F-037.md) | La reapertura global de un periodo no reabre las IES que ya cerraron                                                                                                               | Confirmado    | Confirmado    |
| [F-038](low/F-038.md) | Transiciones leer-luego-escribir sin bloqueo ni CAS y consistencia entre reapertura, devolución y promociones                                                                      | Potencial     | Potencial     |
| [F-039](low/F-039.md) | Máquinas de estado e historiales sin protección en la base de datos                                                                                                                | Confirmado    | No verificado |
| [F-040](low/F-040.md) | La cuenta del estudiante y el plan de condonación no se atan al estado del beneficiario                                                                                            | Confirmado    | Confirmado    |
| [F-041](low/F-041.md) | Un operador de IES puede decidir estados terminales del beneficiario (GRADUATED, BENEFIT_LOST, WITHDRAWN) sin Secretaría                                                           | Confirmado    | Confirmado    |
| [F-043](low/F-043.md) | Segregación de funciones débil en promociones, alertas de riesgo y correcciones de bienestar                                                                                       | Potencial     | Confirmado    |
| [F-044](low/F-044.md) | Importación masiva: abuso funcional (correos de invitación y cuentas), sin cuotas ni registro de lote                                                                              | Confirmado    | Confirmado    |
| [F-045](low/F-045.md) | Exportes de reportes sin tope de filas ni de memoria; archivo almacenado en la BD                                                                                                  | No aplicable  | Confirmado    |
| [F-047](low/F-047.md) | Sin antimalware ni desarme de contenido; imágenes validadas solo por firma                                                                                                         | No aplicable  | Confirmado    |
| [F-049](low/F-049.md) | `/health/ready` público, sin throttle y con consulta a PostgreSQL en cada llamada                                                                                                  | No aplicable  | Confirmado    |
| [F-050](low/F-050.md) | Evidencias: carpeta por número de documento (PII en la ruta), fallos con documentos no alfanuméricos, subida sin comprobar periodo/registro, sin borrado                           | No aplicable  | Confirmado    |
| [F-051](low/F-051.md) | Redis como frontera de confianza: contexto de autenticación sin firmar, `v8.deserialize`, una sola credencial y sin TLS                                                            | No aplicable  | Confirmado    |
| [F-053](low/F-053.md) | Límites de tasa en memoria o dependientes de Redis opcional; `login_attempts` sin purga                                                                                            | Confirmado    | Confirmado    |
| [F-054](low/F-054.md) | Dockerfile y Compose sin endurecimiento de producción (digests, HEALTHCHECK, target dev como root, servicios con credenciales de dueño)                                            | Confirmado    | Confirmado    |
| [F-055](low/F-055.md) | Sin TLS verificado hacia PostgreSQL y sin política de respaldo, retención ni recuperación                                                                                          | No verificado | No verificado |
| [F-056](low/F-056.md) | Robustez de BD: conexiones anidadas en transacciones, vistas eliminadas durante migraciones, restricciones NOT VALID y marcas de tiempo                                            | Potencial     | No verificado |
| [F-058](low/F-058.md) | `website` de datos de contacto de la IES acepta cualquier esquema de URL                                                                                                           | Potencial     | No verificado |
| [F-062](low/F-062.md) | Avisos de alertas de riesgo: se marcan como enviados antes de enviar, sin reintento, y barridos sin líder en cada réplica                                                          | No aplicable  | Confirmado    |
| [F-063](low/F-063.md) | La promoción ignora `academicStatus = FAILED` cuando hay reglas configuradas: un beneficiario reprobado puede quedar ELIGIBLE                                                      | No aplicable  | Confirmado    |
| [F-064](low/F-064.md) | El cierre de la condonación queda bloqueado de forma permanente por cualquier plan que no esté COMPLETED                                                                           | No aplicable  | Confirmado    |
| [F-065](low/F-065.md) | El enlace de recuperación e invitación se codifica dos veces (`encodeURI`) y responde 403 INVALID_CALLBACK_URL; el envío del correo es síncrono y abre una sesión SMTP por mensaje | Confirmado    | Confirmado    |
| [F-067](low/F-067.md) | El estudiante puede leer su ficha de seguimiento completa (observaciones, recomendaciones, notas internas y personal que las registró)                                             | No aplicable  | Potencial     |
| [F-069](low/F-069.md) | Política de contraseñas sin hallazgo propio: mínimo de 8 caracteres, sin comprobación contra contraseñas filtradas y reglas distintas por ruta                                     | Confirmado    | Confirmado    |

### P4 - Informativa (8)

| ID                                             | Título                                                                                                                                                                 | Main         | Develop       |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------- |
| [F-052](informational/F-052.md)                | Revocación con caché de contexto de autenticación: ventanas de hasta 5 minutos y cambios que no la invalidan                                                           | No aplicable | Confirmado    |
| [F-057](informational/F-057.md)                | Endurecimiento menor de API: `Cache-Control`, límites de entrada, contrato OpenAPI y dependencias sin uso                                                              | Confirmado   | No verificado |
| [F-059](informational/F-059.md)                | Higiene del repositorio: SECURITY.md incompleto, scripts de instalación, `.gitignore`, tokens de verificación en claro y comportamientos de better-auth no verificados | Confirmado   | Confirmado    |
| [F-060](informational/F-060.md)                | Reglas de datos menores: programas con beneficiarios vigentes, número de documento sin forma canónica, borradores ilimitados                                           | Confirmado   | Confirmado    |
| [F-061](informational/F-061.md)                | Observabilidad: sin alertas, métricas ni rotación/retención de logs                                                                                                    | Confirmado   | Confirmado    |
| [F-066](informational/F-066.md)                | Los rechazos previos al `ThrottlerGuard` (401, 403, CSRF) no consumen cuota de límite por IP                                                                           | Potencial    | Potencial     |
| [F-068](informational/F-068.md)                | El límite `ip-requests` del login cuenta también los inicios de sesión correctos: un NAT universitario puede quedar bloqueado                                          | No aplicable | Confirmado    |
| [F-070](informational/F-070.md)                | Sin procedimiento de rotación de `BETTER_AUTH_SECRET`, `COOKIE_SECRET` y la clave JWKS                                                                                 | Potencial    | Potencial     |
| Volver al [README de seguridad](../README.md). |
