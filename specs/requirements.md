# Requisitos de Beca de tu Vida

Fuente: `docs/diseno-funcional/diseno-funcional-v1.0.md`. Estado: ✅ hecho, 🟡 parcial, ⬜ pendiente.

## 1. Autenticación y autorización

- ✅ AUTH-001: Los usuarios inician sesión con correo y contraseña.
- ✅ AUTH-002: Las contraseñas se guardan cifradas.
- ✅ AUTH-003: El login entrega una sesión y un JWT de corta duración.
- ✅ AUTH-004: Las rutas privadas rechazan JWT ausentes, falsos o vencidos.
- ✅ AUTH-005: Roles `ADMIN`, `SUPERVISOR`, `IES_OPERATOR` y `STUDENT`.
- ✅ AUTH-006: Permisos por rol según la sección 11 del diseño funcional.
- ✅ AUTH-007: Un operador solo accede a su IES; un estudiante solo a sus datos.
- ✅ AUTH-008: El rol se lee de la base de datos en cada petición.
- ✅ AUTH-009: No hay registro público.
- ✅ AUTH-010: Recuperación de contraseña con enlace de un solo uso y 15 minutos de vigencia.

## 2. IES (HU-01)

- ✅ IES-001: El ADMIN registra IES con NIT único.
- ✅ IES-002: Una IES nueva queda en `DRAFT`.
- ✅ IES-003: Los usuarios consultan las IES de su alcance.
- ✅ IES-004: El ADMIN edita datos y estado con motivo.
- ✅ IES-005: Una IES pasa a `ACTIVE` solo con un modelo de calificación publicado.
- ✅ IES-006: La publicación del primer modelo activa la IES automáticamente.
- ✅ IES-007: Persistencia en PostgreSQL.

## 3. Programas académicos (HU-02)

- ✅ PRG-001: El ADMIN registra programas de una IES con nombre, duración y jornada.
- ✅ PRG-002: Un programa es único por IES, nombre y jornada.
- ✅ PRG-003: Los usuarios consultan los programas de su alcance, con filtros y paginación.
- ✅ PRG-004: El ADMIN edita datos con motivo y activa o desactiva programas; no se borran.
- ✅ PRG-005: Totales de programas y beneficiarios vinculados.
- ✅ PRG-006: Persistencia en PostgreSQL, con bitácora en la misma transacción.

## 4. Periodos académicos (HU-05)

- ✅ PER-001: El ADMIN crea periodos con código único, fechas y ventanas.
- ✅ PER-002: Un periodo nuevo queda en `SCHEDULED`.
- ✅ PER-003: Transiciones `SCHEDULED → OPEN → CLOSED`, y `CLOSED → OPEN` con motivo.
- ✅ PER-004: Un periodo cerrado no se edita sin reapertura.
- ✅ PER-005: El ADMIN amplía el plazo de una IES con motivo.
- ✅ PER-006: El periodo se cierra para toda la plataforma, o por IES con solicitud del operador y aprobación del ADMIN.
- ✅ PER-007: Otros módulos consultan si una IES puede cargar notas (`canWriteGrades`).
- 🟡 PER-008: Abrir el periodo genera las fichas de los estudiantes (hoy solo publica el evento).
- ✅ PER-009: Persistencia en PostgreSQL.

## 5. Beneficiarios (HU-06)

- ✅ BEN-001: Alta individual, con la cuenta del estudiante y su invitación.
- ✅ BEN-002: Listado paginado con filtros.
- ✅ BEN-003: Edición parcial.
- ✅ BEN-004: Cambio de estado con motivo y fecha efectiva.
- ✅ BEN-005: Carga masiva.
- ✅ BEN-006: Reglas de transición de estado (`ACTIVE → GRADUATED` en promoción al completar la duración del programa).

## 6. Bitácora (HU-24)

- ✅ AUD-001: Los cambios sensibles quedan registrados con usuario, rol, IES, motivo e IP.
- ✅ AUD-002: La bitácora es de solo inserción.
- ✅ AUD-003: El ADMIN consulta la bitácora con filtros y paginación.
- ✅ AUD-004: Historial por estudiante.
- ✅ AUD-005: IES y periodos registran por el puerto `AuditLogger` en `audit_logs`, dentro de la misma transacción que el cambio (`PrismaAuditLogger`).

## 7. Pendientes del MVP (sección 14)

- 🟡 Configurador de modelos de calificación (M1-M4) en PostgreSQL: plantillas, borradores, publicación y asignación a IES (HU-03). Versionado y herencia pendientes (BDV-004).
- ✅ Ficha de seguimiento y cálculo de notas: implementado en `academic-tracking` (fichas dinámicas, cortes, historial de correcciones, métricas, inglés condicional obligatorio al cerrar cuando es `EXTRACURRICULAR`, cálculo M1–M4/promedio, máquina de estados y consolidado paginado; evaluación de riesgo acotada al puerto `PendingRiskEvaluator`).
- ✅ Promoción de semestre (`promotions`): evaluación automática al cerrar periodo/IES, clasificación por reglas (`ELIGIBLE`, `NOT_ELIGIBLE`, `REQUIRES_DECISION`), ajuste manual auditado, excepciones aprobadas por `ADMIN`, graduación en último semestre y generación condicional de ficha siguiente periodo.
- ⬜ Autorreportes por ventana.
- ⬜ Plan de condonación y evidencias.
- ⬜ Semáforo de riesgo, dashboards y reportes.

## 8. No funcionales

- ✅ NFR-001: Configuración por variables de entorno.
- ✅ NFR-002: Migraciones de Prisma.
- ✅ NFR-003: Seed reproducible en desarrollo (ver `seeders.md`).
- ✅ NFR-004: Códigos HTTP adecuados.
- ✅ NFR-005: Documentación OpenAPI.
- ✅ NFR-006: Pruebas unitarias, e2e y de integración.
- ✅ NFR-007: Imagen Docker sin vulnerabilidades altas (Trivy) y análisis en SonarQube.
- ✅ NFR-008: Código en inglés; documentación en español.
