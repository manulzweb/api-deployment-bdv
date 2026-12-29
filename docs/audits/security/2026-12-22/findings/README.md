# Hallazgos consolidados

> **CONFIDENCIAL.** Este documento describe debilidades de seguridad de un sistema en uso. NO debe publicarse en un repositorio público ni compartirse fuera del equipo autorizado.

Un archivo por hallazgo consolidado, en la carpeta de su severidad (`critical`, `high`, `medium`, `low`, `informational`; solo existen las carpetas con contenido: no hay hallazgos P0, por lo que no existe `critical/`). La severidad consolidada es la vigente en develop cuando el hallazgo sigue abierto, y la de main cuando ya está mitigado en develop (en ese caso el estado lo indica). Conteo real: 70 hallazgos consolidados: 62 a partir de 160 identificadores originales de los informes de los agentes y 8 (F-063 a F-070) añadidos por la revisión independiente. Los estados admiten "Mitigado parcialmente" (F-013).

### P1 - Alta (3)

| ID                     | Título                                                                                        | Main          | Develop       |
| ---------------------- | --------------------------------------------------------------------------------------------- | ------------- | ------------- |
| [F-001](high.md#f-001) | CI/CD inoperante: ningún control automático (CodeQL, Gitleaks, Trivy, tests, lint) se ejecuta | Confirmado    | Confirmado    |
| [F-002](high.md#f-002) | Protección de ramas, rulesets y CODEOWNERS no exigibles ni verificados                        | No verificado | No verificado |
| [F-007](high.md#f-007) | Login sin throttle dedicado ni bloqueo por cuenta (fuerza bruta y agotamiento de CPU)         | Confirmado    | Mitigado      |

### P2 - Media (14)

| ID                       | Título                                                                                                             | Main         | Develop                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------ | ---------------------------------- |
| [F-003](medium.md#f-003) | Sin Dependabot/Renovate y alertas de Dependabot deshabilitadas                                                     | Confirmado   | Confirmado                         |
| [F-008](medium.md#f-008) | `TRUST_PROXY_HOPS` por defecto 0 y sin validación en producción: cubo de IP único detrás del proxy                 | Potencial    | Confirmado                         |
| [F-010](medium.md#f-010) | Sin MFA para cuentas privilegiadas (ADMIN/SUPERVISOR con alcance global)                                           | Confirmado   | Confirmado                         |
| [F-012](medium.md#f-012) | Un operador de IES puede cambiar el correo de un estudiante y tomar su cuenta vía recuperación pública             | Confirmado   | Confirmado                         |
| [F-013](medium.md#f-013) | Reset/cambio de contraseña no revoca sesiones existentes                                                           | Confirmado   | Mitigado parcialmente (solo reset) |
| [F-024](medium.md#f-024) | Auditoría de la gestión de usuarios fuera de transacción y fail-open                                               | Confirmado   | Confirmado                         |
| [F-028](medium.md#f-028) | PII y texto libre de salud/seguimiento copiados a la bitácora inmutable                                            | Confirmado   | Confirmado                         |
| [F-029](medium.md#f-029) | Lecturas de datos personales y sensibles (bienestar, autorreportes, riesgo) sin auditoría de acceso                | Confirmado   | Confirmado                         |
| [F-031](medium.md#f-031) | Sin registro de autorización/finalidad ni tratamiento especial de datos sensibles y de posibles menores            | Potencial    | Confirmado                         |
| [F-033](medium.md#f-033) | Cifrado en reposo ausente para campos sensibles, evidencias y exportes                                             | Potencial    | Confirmado                         |
| [F-034](medium.md#f-034) | SUPERVISOR accede a valores de bienestar por risk-explanations, reportes y tendencia, contra la decisión de diseño | No aplicable | Confirmado                         |
| [F-042](medium.md#f-042) | Horas ejecutadas del plan de condonación autoreportadas, sin validación y sin posibilidad de corrección            | No aplicable | Confirmado                         |
| [F-046](medium.md#f-046) | Filtros de contenido activo de PDF y DOCX eludibles (PoC en PDF; DOCX reproducido a nivel de expresión regular)    | No aplicable | Confirmado                         |
| [F-048](medium.md#f-048) | Sin cuota de almacenamiento ni límites por subida: agotamiento de disco y de semáforos de subida                   | No aplicable | Confirmado                         |

### P3 - Baja (45)

| ID                    | Título                                                                                                                                                                             | Main          | Develop       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------- |
| [F-004](low.md#f-004) | GitHub Actions y contenedores de CI no fijados por SHA/digest                                                                                                                      | Confirmado    | Confirmado    |
| [F-005](low.md#f-005) | Sin SBOM, firma ni provenance; SonarQube y puertas de calidad no bloquean                                                                                                          | Confirmado    | Confirmado    |
| [F-006](low.md#f-006) | Dependencias con advisories en npm audit (main) y residual en develop                                                                                                              | Potencial     | Mitigado      |
| [F-009](low.md#f-009) | Bloqueo dirigido de cuentas: cualquiera puede bloquear 15 min a otro usuario (incluidos ADMIN)                                                                                     | No aplicable  | Confirmado    |
| [F-011](low.md#f-011) | Creación/ascenso de ADMIN sin segundo aprobador y concentración de funciones en ADMIN                                                                                              | Potencial     | Confirmado    |
| [F-014](low.md#f-014) | Rutas nativas de better-auth (`/api/auth/*`) fuera del pipeline Nest y política de contraseña evadible                                                                             | Confirmado    | Confirmado    |
| [F-015](low.md#f-015) | Parámetros de sesión implícitos y laxos (7 días deslizantes, sin tope absoluto ni de sesiones)                                                                                     | Potencial     | Potencial     |
| [F-016](low.md#f-016) | Eventos de autenticación sin auditoría persistente                                                                                                                                 | Confirmado    | Confirmado    |
| [F-017](low.md#f-017) | Oráculo de tiempo y acoso por correo en recuperación de contraseña                                                                                                                 | Potencial     | Potencial     |
| [F-018](low.md#f-018) | El estado de la IES (INACTIVE/DRAFT) no restringe a sus operadores, estudiantes ni altas                                                                                           | Confirmado    | Confirmado    |
| [F-019](low.md#f-019) | Controles de entorno fail-open: sin `NODE_ENV=production` se activa modo desarrollo (main: cualquier otro valor; develop: valor ausente)                                           | Confirmado    | Confirmado    |
| [F-020](low.md#f-020) | Credenciales de ejemplo, semilla de desarrollo y valores históricos en `.env.example`                                                                                              | Potencial     | Potencial     |
| [F-021](low.md#f-021) | Rol de base de datos con privilegios excesivos (superusuario en main; residuos en develop)                                                                                         | Confirmado    | Potencial     |
| [F-022](low.md#f-022) | Aislamiento entre IES (tenants) solo en la aplicación: sin RLS ni rol por tenant                                                                                                   | Potencial     | Potencial     |
| [F-023](low.md#f-023) | Inmutabilidad de `audit_logs` dependiente del rol de BD, sin hash-chain ni copia externa ni prueba del trigger                                                                     | Confirmado    | Potencial     |
| [F-025](low.md#f-025) | Brechas en pruebas de seguridad (interceptor de auditoría, `/audit-entries`, aislamiento, sesiones, concurrencia)                                                                  | Confirmado    | Confirmado    |
| [F-026](low.md#f-026) | Auditoría de servicios sin IP de origen, sin request id ni access log                                                                                                              | Confirmado    | Confirmado    |
| [F-027](low.md#f-027) | Posible PII en logs de aplicación: sin filtro global de excepciones                                                                                                                | Potencial     | Potencial     |
| [F-030](low.md#f-030) | La descarga de reportes exportados (PII masiva) no se audita                                                                                                                       | No aplicable  | Confirmado    |
| [F-032](low.md#f-032) | Sin mecanismos de supresión, rectificación ni retención para datos personales                                                                                                      | Confirmado    | Confirmado    |
| [F-035](low.md#f-035) | Minimización de PII: listados sin enmascarar, celdas pequeñas en dashboard, correos de alerta con nombre y evidencias sensibles                                                    | Confirmado    | Confirmado    |
| [F-036](low.md#f-036) | Oráculos de existencia entre IES: documento, correo y beneficiario (409/404 distintos, validación masiva)                                                                          | Confirmado    | Confirmado    |
| [F-037](low.md#f-037) | La reapertura global de un periodo no reabre las IES que ya cerraron                                                                                                               | Confirmado    | Confirmado    |
| [F-038](low.md#f-038) | Transiciones leer-luego-escribir sin bloqueo ni CAS y consistencia entre reapertura, devolución y promociones                                                                      | Potencial     | Potencial     |
| [F-039](low.md#f-039) | Máquinas de estado e historiales sin protección en la base de datos                                                                                                                | Confirmado    | No verificado |
| [F-040](low.md#f-040) | La cuenta del estudiante y el plan de condonación no se atan al estado del beneficiario                                                                                            | Confirmado    | Confirmado    |
| [F-041](low.md#f-041) | Un operador de IES puede decidir estados terminales del beneficiario (GRADUATED, BENEFIT_LOST, WITHDRAWN) sin Secretaría                                                           | Confirmado    | Confirmado    |
| [F-043](low.md#f-043) | Segregación de funciones débil en promociones, alertas de riesgo y correcciones de bienestar                                                                                       | Potencial     | Confirmado    |
| [F-044](low.md#f-044) | Importación masiva: abuso funcional (correos de invitación y cuentas), sin cuotas ni registro de lote                                                                              | Confirmado    | Confirmado    |
| [F-045](low.md#f-045) | Exportes de reportes sin tope de filas ni de memoria; archivo almacenado en la BD                                                                                                  | No aplicable  | Confirmado    |
| [F-047](low.md#f-047) | Sin antimalware ni desarme de contenido; imágenes validadas solo por firma                                                                                                         | No aplicable  | Confirmado    |
| [F-049](low.md#f-049) | `/health/ready` público, sin throttle y con consulta a PostgreSQL en cada llamada                                                                                                  | No aplicable  | Confirmado    |
| [F-050](low.md#f-050) | Evidencias: carpeta por número de documento (PII en la ruta), fallos con documentos no alfanuméricos, subida sin comprobar periodo/registro, sin borrado                           | No aplicable  | Confirmado    |
| [F-051](low.md#f-051) | Redis como frontera de confianza: contexto de autenticación sin firmar, `v8.deserialize`, una sola credencial y sin TLS                                                            | No aplicable  | Confirmado    |
| [F-053](low.md#f-053) | Límites de tasa en memoria o dependientes de Redis opcional; `login_attempts` sin purga                                                                                            | Confirmado    | Confirmado    |
| [F-054](low.md#f-054) | Dockerfile y Compose sin endurecimiento de producción (digests, HEALTHCHECK, target dev como root, servicios con credenciales de dueño)                                            | Confirmado    | Confirmado    |
| [F-055](low.md#f-055) | Sin TLS verificado hacia PostgreSQL y sin política de respaldo, retención ni recuperación                                                                                          | No verificado | No verificado |
| [F-056](low.md#f-056) | Robustez de BD: conexiones anidadas en transacciones, vistas eliminadas durante migraciones, restricciones NOT VALID y marcas de tiempo                                            | Potencial     | No verificado |
| [F-058](low.md#f-058) | `website` de datos de contacto de la IES acepta cualquier esquema de URL                                                                                                           | Potencial     | No verificado |
| [F-062](low.md#f-062) | Avisos de alertas de riesgo: se marcan como enviados antes de enviar, sin reintento, y barridos sin líder en cada réplica                                                          | No aplicable  | Confirmado    |
| [F-063](low.md#f-063) | La promoción ignora `academicStatus = FAILED` cuando hay reglas configuradas: un beneficiario reprobado puede quedar ELIGIBLE                                                      | No aplicable  | Confirmado    |
| [F-064](low.md#f-064) | El cierre de la condonación queda bloqueado de forma permanente por cualquier plan que no esté COMPLETED                                                                           | No aplicable  | Confirmado    |
| [F-065](low.md#f-065) | El enlace de recuperación e invitación se codifica dos veces (`encodeURI`) y responde 403 INVALID_CALLBACK_URL; el envío del correo es síncrono y abre una sesión SMTP por mensaje | Confirmado    | Confirmado    |
| [F-067](low.md#f-067) | El estudiante puede leer su ficha de seguimiento completa (observaciones, recomendaciones, notas internas y personal que las registró)                                             | No aplicable  | Potencial     |
| [F-069](low.md#f-069) | Política de contraseñas sin hallazgo propio: mínimo de 8 caracteres, sin comprobación contra contraseñas filtradas y reglas distintas por ruta                                     | Confirmado    | Confirmado    |

### P4 - Informativa (8)

| ID                                             | Título                                                                                                                                                                 | Main         | Develop       |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------- |
| [F-052](informational.md#f-052)                | Revocación con caché de contexto de autenticación: ventanas de hasta 5 minutos y cambios que no la invalidan                                                           | No aplicable | Confirmado    |
| [F-057](informational.md#f-057)                | Endurecimiento menor de API: `Cache-Control`, límites de entrada, contrato OpenAPI y dependencias sin uso                                                              | Confirmado   | No verificado |
| [F-059](informational.md#f-059)                | Higiene del repositorio: SECURITY.md incompleto, scripts de instalación, `.gitignore`, tokens de verificación en claro y comportamientos de better-auth no verificados | Confirmado   | Confirmado    |
| [F-060](informational.md#f-060)                | Reglas de datos menores: programas con beneficiarios vigentes, número de documento sin forma canónica, borradores ilimitados                                           | Confirmado   | Confirmado    |
| [F-061](informational.md#f-061)                | Observabilidad: sin alertas, métricas ni rotación/retención de logs                                                                                                    | Confirmado   | Confirmado    |
| [F-066](informational.md#f-066)                | Los rechazos previos al `ThrottlerGuard` (401, 403, CSRF) no consumen cuota de límite por IP                                                                           | Potencial    | Potencial     |
| [F-068](informational.md#f-068)                | El límite `ip-requests` del login cuenta también los inicios de sesión correctos: un NAT universitario puede quedar bloqueado                                          | No aplicable | Confirmado    |
| [F-070](informational.md#f-070)                | Sin procedimiento de rotación de `BETTER_AUTH_SECRET`, `COOKIE_SECRET` y la clave JWKS                                                                                 | Potencial    | Potencial     |
| Volver al [README de seguridad](../README.md). |
