# Reglas de negocio

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Primero las reglas que cruzan varios dominios y después las de cada uno.

| ID         | Regla                                                                                                                                                                        | Estado                    | Evidencia                                                                                                                                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-PRG-001 | Un operador solo actúa sobre su IES y un becario solo sobre sus datos; fuera de alcance se responde 404 (configurar el modelo de una IES sin permiso responde 403).          | Implementado              | [`scope.service.ts`](../../app/src/modules/auth/services/scope.service.ts)                                                                                                                                          |
| BR-PRG-002 | Toda ruta exige sesión y permiso salvo las marcadas como públicas.                                                                                                           | Implementado              | [`app.module.ts`](../../app/src/app.module.ts), [`access.policy.ts`](../../app/src/common/guards/access.policy.ts)                                                                                                  |
| BR-PRG-003 | Hay como máximo una evaluación, promoción y ficha por becario y periodo, y un autorreporte por becario, periodo y ventana.                                                   | Implementado              | [`tenant/schema.prisma`](../../app/prisma/tenant/schema.prisma) (`@@unique`)                                                                                                                                        |
| BR-PRG-004 | Los componentes ponderados de un modelo deben sumar 100.                                                                                                                     | Implementado              | [`version-content.rules.ts`](../../app/src/modules/grading-models/rules/version-content.rules.ts#L100)                                                                                                              |
| BR-PRG-005 | Una versión de modelo publicada no se edita; se crea otra.                                                                                                                   | Implementado              | [`grading-models.service.ts`](../../app/src/modules/grading-models/services/grading-models.service.ts#L280)                                                                                                         |
| BR-PRG-006 | Un periodo cerrado no admite cambios sin reapertura autorizada con motivo y nueva fecha límite.                                                                              | Implementado              | [`reopen-period.schema.ts`](../../app/src/modules/academic-periods/schemas/reopen-period.schema.ts)                                                                                                                 |
| BR-PRG-007 | La fecha límite de notas es posterior al fin del periodo; una IES puede tener una prórroga posterior a la ordinaria.                                                         | Implementado              | [`period-calendar.ts`](../../app/src/modules/academic-periods/rules/period-calendar.ts), [`effective-deadline.ts`](../../app/src/modules/academic-periods/rules/effective-deadline.ts)                              |
| BR-PRG-008 | Las observaciones son obligatorias con estado académico `AT_RISK` o `FAILED` y al rechazar un plan.                                                                          | Implementado              | [`tracking-validation.rules.ts`](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L233), [`review-plan.schema.ts`](../../app/src/modules/condonation-plans/schemas/review-plan.schema.ts) |
| BR-PRG-009 | Los valores calculados (nota final, estado, riesgo) los produce el sistema, no se digitan.                                                                                   | Implementado              | Esquemas de entrada estrictos; detalle en [academic-tracking](domains/academic-tracking.md) y [monitoring](domains/monitoring.md)                                                                                   |
| BR-PRG-010 | Los cambios sensibles quedan en una bitácora de solo inserción, normalmente en la misma transacción del cambio; `/users` usa un interceptor cuyo fallo no deshace el cambio. | Implementado              | [`prisma-audit-logger.ts`](../../app/src/database/prisma-audit-logger.ts), [`audit.interceptor.ts`](../../app/src/common/interceptors/audit.interceptor.ts)                                                         |
| BR-PRG-011 | Los avisos se disparan por eventos o barridos periódicos y salen por correo.                                                                                                 | Parcialmente implementado | [`modules/notifications`](../../app/src/modules/notifications/) (sin avisos dentro de la aplicación)                                                                                                                |
| BR-PRG-012 | Datos personales y de bienestar con acceso restringido; consentimiento y anonimización.                                                                                      | Parcialmente implementado | Hay restricción por rol (`wellbeing:view`, `wellbeing:record`); no hay consentimiento ni anonimización                                                                                                              |
| BR-PRG-013 | Las fechas de calendario se interpretan en hora de Colombia (`America/Bogota`).                                                                                              | Implementado              | [`period-calendar.ts`](../../app/src/modules/academic-periods/rules/period-calendar.ts)                                                                                                                             |

> Las reglas por dominio se copiaron de las fichas de funcionalidades (`docs/features/`, ya borradas). Describen el commit `1fb824f` y **no se han vuelto a verificar** contra el código actual.

## Identidad y acceso

- **BR-IAM-001** solo un JWT Bearer autentica la API ([provider](../../app/src/modules/auth/providers/jwt-signature.provider.ts#L46)).
- **BR-IAM-002** rol, permisos y alcance salen de la base de datos en cada petición ([servicio](../../app/src/modules/auth/services/authenticated-user.service.ts#L71)).
- **BR-IAM-003** la sesión debe seguir existiendo y ser del usuario ([servicio](../../app/src/modules/auth/services/authenticated-user.service.ts#L46)).
- **BR-IAM-004** falla cerrado ante estado o rol desconocido ([servicio](../../app/src/modules/auth/services/authenticated-user.service.ts#L61)).
- **BR-IAM-005** operador requiere `iesId`, estudiante requiere `studentId` ([servicio](../../app/src/modules/auth/services/authenticated-user.service.ts#L93)).
- **BR-IAM-006** ruta sin declaración de acceso → 403 ([decorador](../../app/src/common/decorators/require-permission.decorator.ts#L18)).
- **BR-IAM-007** fuera de alcance → 404 ([`scope.service.ts`](../../app/src/modules/auth/services/scope.service.ts#L41)).
- **BR-IAM-008** el JWT dura 10 minutos y solo aporta `sub` y `sid` ([config](../../app/src/modules/auth/config/better-auth.config.ts#L100)).
- **BR-IAM-009** no hay auto-registro ([config](../../app/src/modules/auth/config/better-auth.config.ts#L52)).
- **BR-IAM-010** una cuenta no `ACTIVE` no puede abrir sesión por ninguna ruta ([config](../../app/src/modules/auth/config/better-auth.config.ts#L119)).
- **BR-IAM-011** la contraseña de login admite como máximo 128 caracteres ([schema](../../app/src/modules/auth/schemas/login.schema.ts#L16)).
- **BR-IAM-012** sin caché de sesión en cookie, el cierre revoca de inmediato ([config](../../app/src/modules/auth/config/better-auth.config.ts#L71)).
- **BR-IAM-013** respuesta genérica ([servicio](../../app/src/modules/password-recovery/password-recovery.service.ts#L50)).
- **BR-IAM-014** token de recuperación de 15 minutos y un solo uso ([`password-reset.ts`](../../app/src/config/password-reset.ts#L2)).
- **BR-IAM-015** token de invitación de 48 horas ([`password-reset.ts`](../../app/src/config/password-reset.ts#L9)).
- **BR-IAM-016** política de complejidad en `/api/v1/auth/reset-password` ([schema](../../app/src/modules/password-recovery/schemas/reset-password.schema.ts#L3)).
- **BR-IAM-017** 3 solicitudes y 5 restablecimientos por minuto ([controlador](../../app/src/modules/password-recovery/password-recovery.controller.ts#L33)).
- **BR-IAM-018** cada restablecimiento se audita ([notifier](../../app/src/modules/password-recovery/password-reset-notifier.ts#L37)).
- **BR-IAM-019** solo `ADMIN` administra usuarios ([enums](../../app/src/common/enums/index.ts)).
- **BR-IAM-020** roles asignables sin `STUDENT` ([types](../../app/src/modules/users/users.types.ts#L8)).
- **BR-IAM-021** operador con exactamente una IES; Secretaría sin IES ([reglas](../../app/src/modules/users/rules/user-rules.ts#L12)).
- **BR-IAM-022** la IES debe existir y no estar `INACTIVE` ([servicio](../../app/src/modules/users/users.service.ts#L183)).
- **BR-IAM-023** correo único sin distinguir mayúsculas ([servicio](../../app/src/modules/users/users.service.ts#L177)).
- **BR-IAM-024** la cuenta nace sin contraseña; un fallo de correo no la deshace ([invitación](../../app/src/modules/users/password-link-invitation.ts#L35)).
- **BR-IAM-025** las cuentas de estudiante no se editan con `PATCH /users/{id}` ([servicio](../../app/src/modules/users/users.service.ts#L116)).
- **BR-IAM-026** nadie cambia su rol ni se desactiva ([reglas](../../app/src/modules/users/rules/user-rules.ts#L23)).
- **BR-IAM-027** siempre queda un administrador activo, también bajo concurrencia ([DAO](../../app/src/modules/users/dao/better-auth-users.dao.ts#L138)).
- **BR-IAM-028** desactivar cierra las sesiones ([servicio](../../app/src/modules/users/users.service.ts#L94)).
- **BR-IAM-029** no se repite el estado actual ([servicio](../../app/src/modules/users/users.service.ts#L84)).
- **BR-IAM-030** los cambios exigen motivo de 5 a 500 caracteres ([schema](../../app/src/modules/users/schemas/update-user.schema.ts#L12)).
- **BR-IAM-031** dejar de ser operador elimina la IES ([servicio](../../app/src/modules/users/users.service.ts#L149)).
- **BR-IAM-032** la tabla rechaza `UPDATE`, `DELETE` y `TRUNCATE` mediante disparadores ([migración](../../app/prisma/migrations/20261210162233_audit_logs/migration.sql#L38)).
- **BR-IAM-033** credenciales redactadas antes de guardar ([sanitizador](../../app/src/common/utils/sanitize-audit-value.ts#L32)).
- **BR-IAM-034** un alcance IES solo consulta su IES ([servicio](../../app/src/modules/audit/audit.service.ts#L68)).
- **BR-IAM-035** el interceptor registra solo tras el éxito y un fallo no revierte la operación ([interceptor](../../app/src/common/interceptors/audit.interceptor.ts#L85)).
- **BR-IAM-036** límite global 100 peticiones por segundo por cuenta o IP ([`throttle.ts`](../../app/src/config/throttle.ts#L8)).
- **BR-IAM-037** toda escritura fuera de las rutas de autenticación exige `X-CSRF-Token` ([`app.setup.ts`](../../app/src/app.setup.ts#L82)).
- **BR-IAM-038** los valores dinámicos se escapan antes de insertarse en HTML ([`escapeHtml`](../../app/src/modules/mail/mail.service.ts#L312)).
- **BR-IAM-039** TLS obligatorio (implícito en 465, `requireTLS` en el resto), mínimo TLS 1.2 ([módulo](../../app/src/modules/mail/mail.module.ts#L63)).

## Instituciones

- **BR-INS-01** El NIT se normaliza sin espacios, admite solo letras, dígitos, puntos y guiones (sin `..`) y 1-30 caracteres ([`create-ies.schema.ts:19`](../../app/src/modules/ies/schemas/create-ies.schema.ts#L19)).
- **BR-INS-02** El NIT es único sin distinguir mayúsculas y se guarda en mayúsculas ([`ies.service.ts:167`](../../app/src/modules/ies/ies.service.ts#L167)).
- **BR-INS-03** Toda IES nace en estado DRAFT; el cliente no puede fijarlo al crear ([`ies.service.ts:54`](../../app/src/modules/ies/ies.service.ts#L54)).
- **BR-INS-04** La carpeta de almacenamiento (NIT en mayúsculas) se crea dentro de la transacción y se rechaza si ya contiene archivos ([`ies.service.ts:199`](../../app/src/modules/ies/ies.service.ts#L199)).
- **BR-INS-05** El NIT no puede cambiar (salvo mayúsculas) si la carpeta de la IES contiene archivos ([`ies.service.ts:184`](../../app/src/modules/ies/ies.service.ts#L184)).
- **BR-INS-06** Pasar a ACTIVE exige un modelo de calificación asignado a la IES ([`ies.service.ts:109`](../../app/src/modules/ies/ies.service.ts#L109)).
- **BR-INS-07** La primera publicación/asignación de modelo activa una IES en DRAFT; es idempotente ([`ies.service.ts:126`](../../app/src/modules/ies/ies.service.ts#L126)).
- **BR-INS-08** Alcance de IES: ADMIN y SUPERVISOR ven todas, IES_OPERATOR solo la suya, STUDENT ninguna (lista vacía o 404) ([`ies.service.ts:242`](../../app/src/modules/ies/ies.service.ts#L242)).
- **BR-INS-09** Toda modificación de IES exige al menos un campo además de `reason` ([`update-ies.schema.ts:11`](../../app/src/modules/ies/schemas/update-ies.schema.ts#L11)).
- **BR-INS-10** Un programa es único por IES, nombre (sin distinguir mayúsculas) y jornada ([`programs.service.ts:226`](../../app/src/modules/programs/programs.service.ts#L226)).
- **BR-INS-11** La duración del programa es un entero de 1 a 20 semestres ([`create-program.schema.ts:16`](../../app/src/modules/programs/schemas/create-program.schema.ts#L16)).
- **BR-INS-12** Un programa nace activo, en una IES existente, y su IES no puede cambiar ([`programs.service.ts:125`](../../app/src/modules/programs/programs.service.ts#L125)).
- **BR-INS-13** Los programas no se borran: se activan o desactivan; repetir el estado actual es un conflicto ([`programs.service.ts:180`](../../app/src/modules/programs/programs.service.ts#L180)).
- **BR-INS-14** Alcance de programas: global ve todo; operador solo su IES (filtrar otra da vacío); estudiante vacío en listados y 404 en detalle ([`programs.service.ts:269`](../../app/src/modules/programs/programs.service.ts#L269)).
- **BR-INS-15** El conteo de beneficiarios suma las tablas `beneficiaries` de los esquemas migrados, sin filtrar por estado del beneficiario ([`prisma-program-beneficiary.dao.ts:23`](../../app/src/modules/programs/dao/prisma-program-beneficiary.dao.ts#L23)).
- **BR-INS-16** Un periodo nace SCHEDULED y su código es único sin distinguir mayúsculas ([`academic-periods.service.ts:43`](../../app/src/modules/academic-periods/services/academic-periods.service.ts#L43)).
- **BR-INS-17** Calendario coherente: startDate < endDate < gradeDeadline y cada ventana dentro del periodo ([`period-calendar.ts:49`](../../app/src/modules/academic-periods/rules/period-calendar.ts#L49)).
- **BR-INS-18** Fechas sin hora se interpretan en UTC-05:00: inicio del día para inicios, fin del día para límites ([`date.schema.ts:19`](../../app/src/common/schemas/date.schema.ts#L19)).
- **BR-INS-19** Ventanas de autorreporte: dentro de un mismo mes de marzo, junio, septiembre o diciembre (Bogotá), nombre único de máx. 50, sin solaparse y sin `modelId`/`iesId` ([`period-calendar.ts:20`](../../app/src/modules/academic-periods/rules/period-calendar.ts#L20)).
- **BR-INS-20** Cortes: override por IES exige modelo y orden; no se repite (modelo, IES, orden); los modelos referenciados deben ser CUTOFFS y las IES existir ([`period-calendar.ts:69`](../../app/src/modules/academic-periods/rules/period-calendar.ts#L69)).
- **BR-INS-21** En un periodo CLOSED solo se puede editar el código ([`academic-periods.service.ts:213`](../../app/src/modules/academic-periods/services/academic-periods.service.ts#L213)).
- **BR-INS-22** No se puede renombrar ni quitar una ventana de autorreporte que ya tiene respuestas ([`academic-periods.service.ts:164`](../../app/src/modules/academic-periods/services/academic-periods.service.ts#L164)).
- **BR-INS-23** Usuarios no globales solo ven los cortes resueltos para su IES (override de IES, default del modelo, default común) ([`academic-periods.service.ts:88`](../../app/src/modules/academic-periods/services/academic-periods.service.ts#L88)).
- **BR-INS-24** Transiciones de estado: SCHEDULED a OPEN, OPEN a CLOSED, CLOSED a OPEN; cualquier otra es 409 ([`period-lifecycle.service.ts:123`](../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L123)).
- **BR-INS-25** Reabrir exige motivo, `gradeDeadline` futuro y calendario coherente ([`period-lifecycle.service.ts:90`](../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L90)).
- **BR-INS-26** Plazo efectivo de una IES: la prórroga si es posterior al plazo ordinario; si no, el ordinario ([`effective-deadline.ts:7`](../../app/src/modules/academic-periods/rules/effective-deadline.ts#L7)).
- **BR-INS-27** La prórroga exige motivo, periodo no CLOSED, IES sin cierre y fecha posterior al plazo efectivo ([`period-ies.service.ts:62`](../../app/src/modules/academic-periods/services/period-ies.service.ts#L62)).
- **BR-INS-28** Solicitar cierre exige periodo OPEN, IES del operador, sin cierre previo ni solicitud pendiente ([`period-ies.service.ts:91`](../../app/src/modules/academic-periods/services/period-ies.service.ts#L91)).
- **BR-INS-29** Aprobar exige solicitud pendiente y periodo OPEN; bloquea la fila del periodo antes de leer ([`period-ies.service.ts:126`](../../app/src/modules/academic-periods/services/period-ies.service.ts#L126)).
- **BR-INS-30** Rechazar exige motivo y solicitud pendiente, borra los datos de la solicitud y permite solicitar de nuevo ([`period-ies.service.ts:170`](../../app/src/modules/academic-periods/services/period-ies.service.ts#L170)).
- **BR-INS-31** Visibilidad de configuraciones por IES: global todas, operador la suya, estudiante ninguna; sin fila, 404 en detalle ([`period-ies-query.service.ts:28`](../../app/src/modules/academic-periods/services/period-ies-query.service.ts#L28)).
- **BR-INS-32** Una IES puede escribir notas solo si el periodo está OPEN, no cerró para ella y no venció su plazo efectivo ([`period-ies.service.ts:193`](../../app/src/modules/academic-periods/services/period-ies.service.ts#L193)).

## Becarios

- **BR-BEN-001** Solo se registra en una IES del alcance del usuario [`beneficiary-registration.service.ts:75`](../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L75)
- **BR-BEN-002** El programa es de la IES, está activo y contiene el semestre [`program-enrollment.ts:16`](../../app/src/modules/beneficiaries/rules/program-enrollment.ts#L16)
- **BR-BEN-003** La IES debe tener esquema migrado [`beneficiary-registration.service.ts:86`](../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L86)
- **BR-BEN-004** El documento es único entre todas las IES [`beneficiary-registration.service.ts:92`](../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L92), [`schema.prisma:649-663`](../../app/prisma/schema.prisma#L649)
- **BR-BEN-005** El correo es único entre todas las cuentas, sin distinguir mayúsculas [`student-accounts.service.ts:23`](../../app/src/modules/beneficiaries/services/student-accounts.service.ts#L23)
- **BR-BEN-006** Estado inicial `ACTIVE` con fila de historial [`beneficiary-registration.service.ts:27`](../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L27), [`prisma-beneficiary.dao.ts:93-102`](../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L93)
- **BR-BEN-007** El programa se revalida bajo bloqueo compartido [`beneficiary-registration.service.ts:56`](../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L56)
- **BR-BEN-008** La cuenta se crea en la misma transacción, sin contraseña, con correo en minúsculas [`prisma-student-account.dao.ts:46-69`](../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L46)
- **BR-BEN-009** La invitación solo sale al correo vigente, sin contraseña previa y con un máximo de 2 en paralelo [`student-invitations.service.ts:35`](../../app/src/modules/beneficiaries/services/student-invitations.service.ts#L35)
- **BR-BEN-010** La auditoría del alta no copia nombre, documento, correo, teléfono ni colegio [`beneficiary-registration.service.ts:149`](../../app/src/modules/beneficiaries/services/beneficiary-registration.service.ts#L149)
- **BR-BEN-011** Los filtros del cliente solo pueden reducir el alcance [`beneficiary-access.service.ts:44`](../../app/src/modules/beneficiaries/services/beneficiary-access.service.ts#L44)
- **BR-BEN-012** Agrupación de estados en el filtro [`prisma-beneficiary.dao.ts:333-339`](../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L333)
- **BR-BEN-013** Búsqueda literal y orden estable con desempate por nombre e id [`prisma-beneficiary.dao.ts:356-359`](../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L356), [`prisma-beneficiary.dao.ts:305-315`](../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L305)
- **BR-BEN-014** Fuera del alcance responde 404 [`beneficiary-access.service.ts:55`](../../app/src/modules/beneficiaries/services/beneficiary-access.service.ts#L55)
- **BR-BEN-015** Documento, IES, cohorte y estado no se editan por esta ruta [`update-beneficiary.schema.ts:5-22`](../../app/src/modules/beneficiaries/schemas/update-beneficiary.schema.ts#L5)
- **BR-BEN-016** Corregir matrícula exige `ADMIN` y motivo [`beneficiary-update.service.ts:51`](../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L51), [`update-beneficiary.schema.ts:30-35`](../../app/src/modules/beneficiaries/schemas/update-beneficiary.schema.ts#L30)
- **BR-BEN-017** El destino de matrícula se revalida bajo bloqueo y no puede mezclarse con otra edición [`beneficiary-update.service.ts:64`](../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L64)
- **BR-BEN-018** Cambiar el correo desverifica, revoca enlaces y sesiones y reinvita si no hay contraseña [`beneficiary-update.service.ts:66`](../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L66), [`prisma-student-account.dao.ts:110-119`](../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts#L110)
- **BR-BEN-019** Nombre y correo de la cuenta siguen al registro [`student-accounts.service.ts:52`](../../app/src/modules/beneficiaries/services/student-accounts.service.ts#L52)
- **BR-BEN-020** La auditoría guarda los valores leídos bajo bloqueo [`beneficiary-update.service.ts:59`](../../app/src/modules/beneficiaries/services/beneficiary-update.service.ts#L59)
- **BR-BEN-021** Tabla de transiciones por estado y causa; `WITHDRAWN`/`WITHDRAWAL` y `GRADUATED` son finales; de `WITHDRAWN` solo sale la reversión de `BENEFIT_LOSS` [`status-transitions.ts:37-84`](../../app/src/modules/beneficiaries/rules/status-transitions.ts#L37)
- **BR-BEN-022** `SUPERVISOR` solo revierte; la reversión es de `ADMIN` o `SUPERVISOR`; la pérdida y el egreso manual son de `ADMIN` [`program-enrollment.ts:28`](../../app/src/modules/beneficiaries/rules/program-enrollment.ts#L28)
- **BR-BEN-023** Cambio por comparación y escritura (estado y causa), con historial y auditoría [`prisma-beneficiary.dao.ts:243`](../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L243)
- **BR-BEN-024** La causa `CONDONATION` solo se alcanza desde `GRADUATED`/`GRADUATION` por el cierre de condonación [`closure.dao.ts:38`](../../app/src/modules/condonation-plans/dao/closure.dao.ts#L38)
- **BR-BEN-025** La promoción avanza el semestre con auditoría [`beneficiary-promotion.service.ts:58`](../../app/src/modules/beneficiaries/services/beneficiary-promotion.service.ts#L58)
- **BR-BEN-026** La graduación por promoción respeta la tabla [`beneficiary-promotion.service.ts:84`](../../app/src/modules/beneficiaries/services/beneficiary-promotion.service.ts#L84)
- **BR-BEN-027** Límites de archivo y filas [`import-template.ts:51-68`](../../app/src/modules/beneficiaries/import/import-template.ts#L51)
- **BR-BEN-027** Cada estado admite solo sus causas (también por `CHECK` en la base de datos) [`status-transitions.ts:49`](../../app/src/modules/beneficiaries/rules/status-transitions.ts#L49)
- **BR-BEN-028** El libro es entrada no confiable: sin macros, enlaces externos, fórmulas ni DOCTYPE [`xlsx-reader.ts:52-58`](../../app/src/modules/beneficiaries/import/xlsx-reader.ts#L52), [`xml-scanner.ts:92-96`](../../app/src/modules/beneficiaries/import/xml-scanner.ts#L92)
- **BR-BEN-029** Cabeceras en la fila 1, `sex` opcional [`beneficiary-import.validator.ts:104-128`](../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L104)
- **BR-BEN-030** Tipos de celda estrictos [`beneficiary-import.validator.ts:167-221`](../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L167)
- **BR-BEN-031** Gana la primera fila válida de cada documento y correo [`beneficiary-import.validator.ts:234-262`](../../app/src/modules/beneficiaries/import/beneficiary-import.validator.ts#L234)
- **BR-BEN-032** Cada fila es independiente; la infraestructura detiene todo [`beneficiary-import.service.ts:49-69`](../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L49), [`beneficiary-import.service.ts:131-165`](../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L131)
- **BR-BEN-033** La revisión no escribe y no garantiza el resultado posterior [`beneficiary-import.service.ts:72-93`](../../app/src/modules/beneficiaries/beneficiary-import.service.ts#L72)
- **BR-BEN-034** Máximo 2 revisiones o importaciones simultáneas por instancia [`import-template.ts:78-81`](../../app/src/modules/beneficiaries/import/import-template.ts#L78), [`beneficiary-import.controller.ts:59`](../../app/src/modules/beneficiaries/beneficiary-import.controller.ts#L59)

## Seguimiento académico

- **BR-TRK-001** Una ficha por beneficiario y periodo ([`schema.prisma`](../../app/prisma/tenant/schema.prisma#L283)).
- **BR-TRK-002** La apertura manual exige beneficiario `ACTIVE` ([`tracking-records.service.ts`](../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L48)).
- **BR-TRK-003** Escribir exige periodo `OPEN`, IES no cerrada y fecha no posterior al plazo efectivo ([`period-ies.service.ts`](../../app/src/modules/academic-periods/services/period-ies.service.ts#L193)).
- **BR-TRK-004** Versión vigente: asignación `PUBLISHED` con `desde <= inicio del periodo < hasta`; gana la de programa sobre la general de la IES ([`prisma-effective-grading-model.dao.ts`](../../app/src/modules/academic-tracking/dao/prisma-effective-grading-model.dao.ts#L72), [`pickEffectiveVersionId`](../../app/src/modules/academic-tracking/dao/effective-grading-model.dao.ts#L9)).
- **BR-TRK-005** La ficha fija `versionId`, `programId` y `semester` al crearse.
- **BR-TRK-006** Al abrir un periodo se generan fichas para los beneficiarios `ACTIVE` con modelo aplicable, y cada 5 minutos las que falten, salvo en periodos reabiertos ([`tracking-generation.service.ts`](../../app/src/modules/academic-tracking/services/tracking-generation.service.ts)).
- **BR-TRK-007** La promoción es idempotente; solo una ficha `OPEN` cambia de semestre ([`alignSemester`](../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L186)).
- **BR-TRK-008** Solo `OPEN` y `CORRECTION_PENDING` admiten edición ([L70](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L70)).
- **BR-TRK-009** El componente debe ser de la versión de la ficha ([L83](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L83)).
- **BR-TRK-010** Una nota enviada solo cambia por corrección con motivo nuevo ([L97](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L97), [L106](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L106); [trigger](../../app/prisma/tenant/migrations/20261215000100_grading_rules/migration.sql#L129)).
- **BR-TRK-011** En modelos `CUTOFFS`, todo corte anterior debe tener registro; para enviar, los obligatorios anteriores deben estar enviados ([L494](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L494)).
- **BR-TRK-012** Nota dentro de escala y precisión; enviar exige valor ([L189](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L189)).
- **BR-TRK-013** Sin calificar: sin nota y con motivo ([L150](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L150)).
- **BR-TRK-014** `gradedOn` dentro del periodo, UTC-5 ([L480](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L480)).
- **BR-TRK-015** `progressPct` solo en acumulado/avance; obligatorio al enviar en `PROGRESS`; estrictamente creciente; proyección ≤ `scaleMax` ([L532](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L532)).
- **BR-TRK-016** Observaciones obligatorias con `AT_RISK`/`FAILED` al enviar, corregir y cerrar ([L234](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L234)).
- **BR-TRK-017** Los borradores no intervienen ([L78](../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L78)).
- **BR-TRK-018** Fórmulas por tipo de modelo ([L125](../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L125)).
- **BR-TRK-019** Final solo con todos los componentes enviados ([L112](../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L112)).
- **BR-TRK-020** Decisión con decimales exactos; almacenamiento truncado a 2 ([L308](../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L308)).
- **BR-TRK-021** Con final: `PASSED` si `>= passingGrade` y sin exceso de perdidas, si no `FAILED` (la asistencia no influye). Sin final: `AT_RISK` si estimada < `riskThreshold` (o `passingGrade`), asistencia baja o exceso de perdidas; si no, `null` ([L329](../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L329)).
- **BR-TRK-022** `SHARP_GRADE_DROP`: solo `CUTOFFS`, al enviar/corregir, si la caída respecto al último corte anterior enviado y calificado es **mayor** que el 20 % del rango de la escala ([L348](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L348)).
- **BR-TRK-023** Advertencia si la asistencia es menor que el mínimo del modelo ([L429](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L429)).
- **BR-TRK-024** Asistencia, perdidas y méritos solo si el modelo los sigue ([L302](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L302)).
- **BR-TRK-025** Inglés solo en `EXTRACURRICULAR`; `passed = grade >= englishPassingGrade`, o `null` sin alguno de los dos ([`resolveEnglishPayload`](../../app/src/modules/academic-tracking/services/tracking-metrics.service.ts#L176)).
- **BR-TRK-026** Máquina de estados ([L450](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L450)).
- **BR-TRK-027** Completitud para solicitar y cerrar ([L252](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L252), [L279](../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L279)).
- **BR-TRK-028** Devolver exige motivo y limpia `closedAt` ([`returnForCorrection`](../../app/src/modules/academic-tracking/services/tracking-workflow.service.ts#L92)).
- **BR-TRK-029** Cerrar/devolver no dependen del plazo de notas; solo de que el periodo no esté cerrado (global en la aplicación; también por IES en BD) ([`close`](../../app/src/modules/academic-tracking/services/tracking-workflow.service.ts#L77)).
- **BR-TRK-030** Alcance: GLOBAL ve todo; operador su IES; estudiante sus propias fichas. Fuera de alcance: 404 en recursos, lista vacía en el listado ([`access.policy.ts`](../../app/src/common/guards/access.policy.ts)).
- **BR-TRK-031** Cada mutación de ficha, nota e inglés se audita en su transacción ([`prisma-audit-logger.ts`](../../app/src/database/prisma-audit-logger.ts)).
- **BR-TRK-032** Escrituras sobre una misma ficha serializadas con bloqueo de fila ([DAO L95](../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L95)).

## Calificación y promoción

- **BR-GRP-001** Solo `ADMIN` edita el catálogo (`grading-models.service.ts:47`).
- **BR-GRP-002** Código único sin distinguir mayúsculas, guardado en mayúsculas (`grading-models.service.ts:75`, `:267`).
- **BR-GRP-003** Todo modelo nace con versión 1 `DRAFT` (`:81`).
- **BR-GRP-004** `scaleMin < scaleMax`; `passingGrade` y `riskThreshold` dentro de la escala (`version-content.rules.ts:109`).
- **BR-GRP-005** Asistencia, inglés y materias perdidas llevan valor solo si se controlan (`:128`).
- **BR-GRP-006** La configuración concuerda con `modelType`: `CUTOFFS` exige `cutoffConfig` y `projectProgress` solo con `PROGRESS`; `DIRECT` tiene una nota; `AVERAGE` exige `averageType` y 2–5 notas (`:172`–`:225`).
- **BR-GRP-007** Nombres de componente únicos, 1–6 cortes, pesos solo en modelos ponderados (`:227`).
- **BR-GRP-008** Las reglas de riesgo usan indicadores conocidos y no asignan `NO_DATA` (`:158`).
- **BR-GRP-009** Máximo 5 reglas de promoción y 5 de riesgo, escala hasta 100 y dos decimales (`version-content.schema.ts:14`, `:107`).
- **BR-GRP-010** Al crear o editar, `riskThreshold = passingGrade` (`version-content.input.ts:11`).
- **BR-GRP-011** Solo un `DRAFT` se edita o publica (`grading-models.service.ts:281`).
- **BR-GRP-012** En modelos ponderados todos los componentes tienen peso y suman exactamente 100 (`version-content.rules.ts:85`).
- **BR-GRP-013** La base congela la versión publicada (solo admite pasar a `ARCHIVED`) y sus componentes y configuraciones ([`migration.sql`](../../app/prisma/migrations/20261215000000_grading_rules/migration.sql#L14)). Las tablas `promotion_rules` y `risk_rules` no tienen ese disparador (F-GRP-017).
- **BR-GRP-014** Solo se revisa la última versión publicada y sin borrador posterior (`grading-models.service.ts:122`).
- **BR-GRP-015** Configura `ADMIN`, u operador de la IES si esta delega (`access.policy.ts`, `canConfigureGradingModel`).
- **BR-GRP-016** Solo versiones `PUBLISHED` (`:269`; disparador `bdv_ies_grading_model_valid`).
- **BR-GRP-017** La asignación no puede cubrir periodos cerrados (`:184`).
- **BR-GRP-018** Empieza después de toda asignación previa del mismo destino (`:200`).
- **BR-GRP-019** La asignación abierta se cierra en el inicio de la nueva (`:216`).
- **BR-GRP-020** El programa pertenece a la IES (`:165`).
- **BR-GRP-021** Seguimientos abiertos con notas exigen decisión y motivo (`:139`).
- **BR-GRP-022** Seguimientos sin notas pasan a la nueva versión; la asignación por programa prevalece (`prisma-grading-model-assignment.dao.ts:44`).
- **BR-GRP-023** La primera asignación activa una IES `DRAFT` ([`ies.service.ts`](../../app/src/modules/ies/ies.service.ts#L126)).
- **BR-GRP-024** Periodo cerrado global o para la IES (`promotion-context.service.ts:185`).
- **BR-GRP-025** Solo beneficiarios `ACTIVE` (`prisma-promotion-evaluation.dao.ts:63`).
- **BR-GRP-026** Seguimiento `CLOSED` obligatorio (`promotion-evaluator.rules.ts:241`).
- **BR-GRP-027** Reglas del modelo sustituyen a las globales (`:263`).
- **BR-GRP-028** Sin reglas decide `academicStatus` (`:165`).
- **BR-GRP-029** Bloqueante → no elegible; informativa o `AT_RISK` → decisión (`:274`).
- **BR-GRP-030** Los ya promovidos no se reevalúan (`promotion-evaluations.service.ts:220`).
- **BR-GRP-031** La reevaluación conserva el ajuste manual (`prisma-promotion-evaluation.dao.ts:177`).
- **BR-GRP-032** Ajuste con motivo y solo antes de ejecutar (`promotion-evaluator.rules.ts:318`).
- **BR-GRP-033** Un no elegible calculado no se ajusta: requiere excepción (`promotion-evaluations.service.ts:129`).
- **BR-GRP-034** No procede para elegibles ni tras ejecutar, y es única (`promotion-evaluator.rules.ts:335`).
- **BR-GRP-035** Solo se resuelven `PENDING` antes de ejecutar; rechazar exige motivo (`:363`).
- **BR-GRP-036** Solo `ADMIN` aprueba o rechaza ([`enums`](../../app/src/common/enums/index.ts), `PERMISSIONS_BY_ROLE`).
- **BR-GRP-037** Tabla de resolución (`promotion-evaluator.rules.ts:394`).
- **BR-GRP-038** Último semestre gradúa (`:401`, `:473`).
- **BR-GRP-039** Promovido +1; no promovido igual (`:463`).
- **BR-GRP-047** Si el semestre de algún beneficiario ya no es el que se evaluó, la ejecución responde 409 y hay que volver a evaluar. Se comprueba antes de empezar, sin escribir nada, y otra vez con cada beneficiario bloqueado. Si cambia durante la ejecución, los grupos de 25 ya guardados se conservan y al repetirla se sigue con los que falten ([`promotion-selection.ts`](../../app/src/modules/promotions/rules/promotion-selection.ts), [`student-promotion.service.ts`](../../app/src/modules/promotions/services/student-promotion.service.ts)).
- **BR-GRP-048** Si el programa del beneficiario, o su duración, ya no es el evaluado, la ejecución responde 409 y hay que volver a evaluar ([`promotion-selection.ts`](../../app/src/modules/promotions/rules/promotion-selection.ts)).
- **BR-GRP-049** Una ejecución repetida omite a quien ya se promovió. Responde 409 si se pide un solo beneficiario ya promovido o si la decisión enviada contradice el resultado guardado.
- **BR-GRP-050** Con una excepción `PENDING` y sin decisión explícita, la ejecución masiva deja fuera al beneficiario y lo cuenta en `skippedPendingExceptionCount`. Si se pide solo ese beneficiario, responde 409.
- **BR-GRP-040** Una promoción por beneficiario y periodo (`promotion-execution.service.ts:129`; índice único).
- **BR-GRP-041** Destino explícito distinto, `OPEN` y no cerrado para la IES (`promotion-context.service.ts:237`).
- **BR-GRP-042** Seguimiento siguiente solo para no graduados (`promotion-execution.service.ts:226`).
- **BR-GRP-043** Toda `NOT_PROMOTED` abre alerta y plan de mejora con el mismo identificador ([`improvement.dao.ts`](../../app/src/modules/promotions/dao/improvement.dao.ts#L7), `prisma-promotion.dao.ts:67`).
- **BR-GRP-044** Cada promoción recalcula el riesgo (`promotions.module.ts:41`).
- **BR-GRP-045** El estudiante solo ve sus promociones (`promotion-context.service.ts:64`).
- **BR-GRP-046** El cierre de periodo genera evaluaciones en segundo plano ([`promotion-events.listener.ts`](../../app/src/modules/promotions/listeners/promotion-events.listener.ts)).

## Acompañamiento

- **BR-STS-001** Una versión nunca se edita; cada cambio crea otra y pasa a ser la única activa [DAO](../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.ts#L80)
- **BR-STS-002** La versión guarda copia de cada pregunta, opción y puntaje [DAO](../../app/src/modules/self-reports/dao/prisma-self-report-form.dao.ts#L125)
- **BR-STS-003** Subconjunto no vacío y sin repetidos; la condicional exige su padre [form-configuration.ts](../../app/src/modules/self-reports/rules/form-configuration.ts#L14)
- **BR-STS-004** Sin `scoring`, las bandas se heredan de la versión anterior; con él, se fijan las enviadas [service](../../app/src/modules/self-reports/services/self-report-forms.service.ts#L112)
- **BR-STS-005** Puntuación completa: toda opción de pregunta puntuada con puntaje, bandas únicas, ascendentes y que cubran el menor puntaje [trend-scoring.ts](../../app/src/modules/self-reports/rules/trend-scoring.ts#L57)
- **BR-STS-006** Identidad, IES, ventana, fecha y tendencia las fija el servidor [service](../../app/src/modules/self-reports/services/self-reports.service.ts#L95)
- **BR-STS-007** Solo periodos `OPEN`; ventana inclusiva, en un mes 03/06/09/12 de Colombia [context](../../app/src/modules/self-reports/services/self-report-context.service.ts#L52), [calendar](../../app/src/modules/academic-periods/rules/period-calendar.ts#L12)
- **BR-STS-008** Exactamente una ventana abierta y con nombre de hasta 50 [window](../../app/src/modules/self-reports/rules/self-report-window.ts#L42)
- **BR-STS-009** Solo becarios `ACTIVE` (provisional) [eligibility](../../app/src/modules/self-reports/rules/self-report-eligibility.ts#L7)
- **BR-STS-010** Un envío por becario, periodo y ventana [DAO](../../app/src/modules/self-reports/dao/prisma-self-report.dao.ts#L104), índice único
- **BR-STS-011** Obligatorias visibles respondidas; condicional solo si se eligió su opción [answers](../../app/src/modules/self-reports/rules/self-report-answers.ts#L45)
- **BR-STS-012** Tendencia = promedio sin redondeo de respuestas puntuadas; banda con mayor mínimo alcanzado; `null` sin respuestas puntuables [trend](../../app/src/modules/self-reports/rules/trend-scoring.ts#L31)
- **BR-STS-013** La auditoría guarda el número de respuestas, no su contenido ni la tendencia [service](../../app/src/modules/self-reports/services/self-reports.service.ts#L150)
- **BR-STS-014** El alcance restringe los filtros; fuera de alcance es 404 o página vacía [service](../../app/src/modules/self-reports/services/self-report-query.service.ts#L92)
- **BR-STS-015** Respuestas visibles solo a ADMIN y al estudiante propietario [visibility](../../app/src/modules/self-reports/rules/answer-visibility.ts#L15)
- **BR-STS-016** Puntajes visibles solo a ADMIN [visibility](../../app/src/modules/self-reports/rules/answer-visibility.ts#L27)
- **BR-STS-017** El detalle usa la versión respondida, no la activa [service](../../app/src/modules/self-reports/services/self-report-query.service.ts#L114)
- **BR-STS-018** Respuestas exportables solo por ADMIN [visibility](../../app/src/modules/self-reports/rules/answer-visibility.ts#L37)
- **BR-STS-019** Máximo 10 000 filas [query service](../../app/src/modules/self-reports/services/self-report-query.service.ts#L34)
- **BR-STS-020** Toda exportación se audita sin las filas [export service](../../app/src/modules/self-reports/services/self-report-export.service.ts#L75)
- **BR-STS-021** El texto nunca se interpreta como fórmula [xlsx-writer](../../app/src/common/utils/xlsx-writer.ts#L16)
- **BR-STS-030** Intervalo entero de 1 a 12 meses [schema](../../app/src/modules/wellbeing/schemas/frequency.schema.ts#L3), CHECK
- **BR-STS-031** Congelado tras el primer indicador de la ficha [DAO](../../app/src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts#L109)
- **BR-STS-032** Sin intervalo hay una medición por ficha (ciclo 1) [cycle](../../app/src/modules/wellbeing/rules/wellbeing-cycle.ts#L19)
- **BR-STS-033** Con intervalo, solo hay ciclo dentro del periodo [cycle](../../app/src/modules/wellbeing/rules/wellbeing-cycle.ts#L20)
- **BR-STS-040** Catálogo cerrado de 4 indicadores ligados a su dimensión [catalog](../../app/src/modules/wellbeing/rules/wellbeing-catalog.ts#L11), CHECK
- **BR-STS-041** Valor coherente con la escala [catalog](../../app/src/modules/wellbeing/rules/wellbeing-catalog.ts#L48), CHECK
- **BR-STS-042** Un valor por ficha, indicador y ciclo [service](../../app/src/modules/wellbeing/wellbeing.service.ts#L112), índice único
- **BR-STS-043** Escritura solo con periodo abierto y ficha editable, revalidado bajo bloqueo [service](../../app/src/modules/wellbeing/wellbeing.service.ts#L245)
- **BR-STS-044** Filas sin escala son de solo lectura [service](../../app/src/modules/wellbeing/wellbeing.service.ts#L287)
- **BR-STS-045** La observación no entra en auditoría ni evento [service](../../app/src/modules/wellbeing/wellbeing.service.ts#L377)
- **BR-STS-046** El motivo de corrección es un código, no texto libre [schema](../../app/src/modules/wellbeing/schemas/wellbeing-indicator.schema.ts#L80)
- **BR-STS-047** Un indicador ausente significa sin información, no valor bajo contrato: no existe valor `NONE` ([schema](../../app/src/modules/wellbeing/schemas/wellbeing-indicator.schema.ts#L25))

## Condonación

- **BR-CON-01** El catálogo solo lista actividades activas, ordenadas por nombre y con "Otra" al final. [`prisma-activity-catalog.dao.ts:26`](../../app/src/modules/condonation-plans/dao/prisma-activity-catalog.dao.ts#L26)
- **BR-CON-02** Toda actividad del plan referencia un ítem de catálogo existente y activo y "Otra" exige descripción. [`plan-content.rules.ts:48`](../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L48)
- **BR-CON-03** La fecha final debe ser estrictamente posterior a la inicial. [`plan-content.rules.ts:34`](../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L34)
- **BR-CON-04** La intensidad total es la suma (en centésimas) de las horas comprometidas y nunca la envía el cliente. [`plan-content.rules.ts:18`](../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L18)
- **BR-CON-05** No puede haber solapamiento de fechas (extremos incluidos) con otro plan activo (IN_REVIEW, APPROVED, IN_PROGRESS, REPORT_SUBMITTED) del beneficiario. [`plan-content.rules.ts:80`](../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L80)
- **BR-CON-06** Un beneficiario condonado (causa `CONDONATION`) no puede recibir planes nuevos. [`condonation-plans.service.ts:90`](../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L90)
- **BR-CON-07** Solo se editan planes DRAFT o REJECTED. [`plan-status.rules.ts:75`](../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L75)
- **BR-CON-08** Un plan REJECTED solo lo corrige el rol IES_OPERATOR. [`condonation-plans.service.ts:143`](../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L143)
- **BR-CON-09** El alcance limita listas y accesos: estudiante a sus planes, operador a su IES; fuera de alcance es 404 o lista vacía. [`condonation-plans.service.ts:227`](../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L227)
- **BR-CON-10** Transiciones de estado permitidas según la tabla TRANSITIONS; los tres resultados son finales. [`plan-status.rules.ts:16`](../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L16)
- **BR-CON-11** Enviar a revisión congela una versión inmutable; tras un rechazo la versión sube en uno. [`plan-workflow.service.ts:63`](../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L63)
- **BR-CON-12** Rechazar exige observaciones e incrementa rejectionCount; aprobar registra aprobador y fecha. [`plan-workflow.service.ts:170`](../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L170)
- **BR-CON-13** Cambiar de estado es compare-and-set; si otro request lo cambió se responde 409. [`prisma-condonation-plan.dao.ts:195`](../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L195)
- **BR-CON-14** Solo se registran actividades en planes APPROVED o IN_PROGRESS y sobre una actividad comprometida del mismo plan. [`plan-executions.service.ts:38`](../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L38)
- **BR-CON-15** La primera ejecución pasa el plan de APPROVED a IN_PROGRESS. [`plan-executions.service.ts:54`](../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L54)
- **BR-CON-16** El avance es horas ejecutadas sobre comprometidas, sin tope de 100 %. [`plan-progress.rules.ts:11`](../../app/src/modules/condonation-plans/rules/plan-progress.rules.ts#L11)
- **BR-CON-17** El resultado de la evaluación fija el semáforo: COMPLETED GREEN, PARTIAL YELLOW, NOT_COMPLETED RED. [`plan-status.rules.ts:50`](../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L50)
- **BR-CON-18** Solo ADMIN emite el cierre de condonación. [`closure.service.ts:48`](../../app/src/modules/condonation-plans/services/closure.service.ts#L48)
- **BR-CON-19** El cierre exige plan COMPLETED, horas cumplidas, al menos una evidencia ACCEPTED y ninguna PENDING. [`closure.service.ts:20`](../../app/src/modules/condonation-plans/services/closure.service.ts#L20)
- **BR-CON-20** El cierre exige que todos los planes del beneficiario estén COMPLETED. [`closure.service.ts:57`](../../app/src/modules/condonation-plans/services/closure.service.ts#L57)
- **BR-CON-21** El cierre solo pasa la causa de GRADUATION a CONDONATION (el estado sigue GRADUATED) y deja historial con id igual al del plan. [`closure.dao.ts:39`](../../app/src/modules/condonation-plans/dao/closure.dao.ts#L39)
- **BR-CON-22** Archivo de evidencia: extensión permitida, MIME declarado y contenido deben coincidir; no vacío; máximo 10 MiB. [`evidence-file.ts:131`](../../app/src/modules/evidences/rules/evidence-file.ts#L131)
- **BR-CON-23** Se intenta rechazar PDF con contenido activo u object streams no inspeccionables, pero el filtro se elude en variantes reproducidas (F-CON-01, F-SEC-01). [`pdf-content.ts:60`](../../app/src/modules/evidences/rules/pdf-content.ts#L60)
- **BR-CON-24** Se intenta rechazar DOC/DOCX con macros, objetos embebidos, referencias externas, cifrado o DDE, pero hay variantes de referencias externas y DDE en DOCX que se aceptan (F-CON-02). [`office-content.ts:48`](../../app/src/modules/evidences/rules/office-content.ts#L48)
- **BR-CON-25** Un plan solo acepta evidencias en DRAFT, REJECTED, APPROVED o IN_PROGRESS y debe ser del mismo beneficiario y periodo. [`plan-evidence.ts:8`](../../app/src/modules/evidences/rules/plan-evidence.ts#L8)
- **BR-CON-26** Entrevista y registro de seguimiento adjuntos deben ser del mismo beneficiario y periodo. [`prisma-evidence.dao.ts:102`](../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L102)
- **BR-CON-27** Una nueva versión reemplaza solo a la última, con mismo dueño, periodo, adjuntos y tipo. [`prisma-evidence.dao.ts:122`](../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L122)
- **BR-CON-28** La ruta física nunca sale por la API; el nombre de descarga es evidence-<id>.<ext>. [`evidences.service.ts:206`](../../app/src/modules/evidences/evidences.service.ts#L206)
- **BR-CON-29** Un archivo cuyo SHA-256 no coincide no se sirve (500). [`evidences.service.ts:216`](../../app/src/modules/evidences/evidences.service.ts#L216)
- **BR-CON-30** Cada subida, revisión y descarga queda auditada en la tabla de auditoría. [`evidences.service.ts:264`](../../app/src/modules/evidences/evidences.service.ts#L264)
- **BR-CON-31** Solo se revisan evidencias PENDING; rechazar exige comentario. [`prisma-evidence.dao.ts:47`](../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L47)
- **BR-CON-32** Máximo 8 subidas simultáneas por instancia y 60 peticiones por minuto, cuenta y ruta de evidencias. [`file-storage.ts:18`](../../app/src/config/file-storage.ts#L18)
- **BR-CON-33** El almacenamiento valida cada segmento de ruta, no sigue enlaces en el último segmento, no sobrescribe y usa permisos 0700/0600. [`local-file-storage.ts:23`](../../app/src/modules/storage/local-file-storage.ts#L23)
- **BR-CON-34** El NIT de una IES queda bloqueado cuando su carpeta contiene archivos, y no se reutiliza una carpeta con archivos. [`ies.service.ts:188`](../../app/src/modules/ies/ies.service.ts#L188)

## Monitoreo

- **BR-MON-001** El nivel de cada dimensión es el peor nivel entre sus indicadores disponibles que tengan reglas; sin datos es `NO_DATA` sin puntaje. [`calculate-risk.ts:85`](../../app/src/modules/risk/rules/calculate-risk.ts#L85)
- **BR-MON-002** Un indicador con reglas en el que ninguna se cumple queda en `MINIMAL`. [`calculate-risk.ts:80`](../../app/src/modules/risk/rules/calculate-risk.ts#L80)
- **BR-MON-003** Precedencia de reglas por indicador: base < globales en BD < política global < versión del modelo < política de la IES. Cada capa reemplaza la banda completa del indicador que declara. [`risk-engine.service.ts:38`](../../app/src/modules/risk/services/risk-engine.service.ts#L38)
- **BR-MON-004** La política aplicada (modo y pesos) es la de la IES, si no la global, si no la inicial (`WORST`, 25/25/25/25). [`risk-engine.service.ts:56`](../../app/src/modules/risk/services/risk-engine.service.ts#L56)
- **BR-MON-005** El nivel general excluye dimensiones sin datos o con peso 0. En `WORST` toma el peor. En `WEIGHTED` promedia puntajes (0, 33.33, 66.67, 100) y usa las reglas `OVERALL/score` si existen, o el nivel más cercano. [`calculate-risk.ts:111`](../../app/src/modules/risk/rules/calculate-risk.ts#L111)
- **BR-MON-006** Observaciones críticas (autorreporte `ON_ALERT`, no promovido) generan alerta sin importar el nivel general. [`collect-signals.ts:61`](../../app/src/modules/risk/rules/collect-signals.ts#L61)
- **BR-MON-007** La tendencia compara contra el corte anterior del mismo periodo o un periodo anterior, ignorando `NO_DATA`. [`risk-engine.service.ts:47`](../../app/src/modules/risk/services/risk-engine.service.ts#L47)
- **BR-MON-008** Si nivel, puntaje y reglas aplicadas no cambian, no se insertan filas nuevas ni se sincroniza la alerta. [`risk-engine.service.ts:68`](../../app/src/modules/risk/services/risk-engine.service.ts#L68)
- **BR-MON-009** La ausencia de datos no cuenta como recuperación: con general `NO_DATA` y sin críticas no se toca la alerta. [`risk-engine.service.ts:148`](../../app/src/modules/risk/services/risk-engine.service.ts#L148)
- **BR-MON-010** Solo se sigue el riesgo de beneficiarios `ACTIVE` o `SUSPENDED` (con cualquier causa); el trabajo de los demás se descarta. [`risk-defaults.ts:11`](../../app/src/modules/risk/rules/risk-defaults.ts#L11)
- **BR-MON-011** Solo se calcula en periodos `OPEN` no cerrados para la IES, salvo trabajo final (`is_final`) o cálculo de promoción. [`prisma-risk.dao.ts:213`](../../app/src/modules/risk/dao/prisma-risk.dao.ts#L213)
- **BR-MON-012** Un trabajo fallido se reintenta con espera `min(60*2^intentos, 3600)` s y se aparca tras 5 fallos. [`prisma-risk.dao.ts:361`](../../app/src/modules/risk/dao/prisma-risk.dao.ts#L361)
- **BR-MON-013** Al motor no entra texto libre, respuestas, observaciones médicas ni documentos. [`collect-signals.ts:142`](../../app/src/modules/risk/rules/collect-signals.ts#L142)
- **BR-MON-014** El recálculo manual exige motivo (1-500), periodo existente y beneficiario en estado seguido. [`risk.service.ts:69`](../../app/src/modules/risk/services/risk.service.ts#L69)
- **BR-MON-015** Todo recálculo manual exitoso se audita en la misma transacción, aunque no cambie el resultado. [`risk.service.ts:85`](../../app/src/modules/risk/services/risk.service.ts#L85)
- **BR-MON-016** Solo `ADMIN` recibe `appliedRules` en historial, vigentes y recálculo. [`risk.mapper.ts:18`](../../app/src/modules/risk/mapper/risk.mapper.ts#L18)
- **BR-MON-017** El alcance se valida sobre el beneficiario leído de la BD; fuera de alcance responde 404. [`risk.service.ts:27`](../../app/src/modules/risk/services/risk.service.ts#L27)
- **BR-MON-018** La explicación muestra, por indicador, el valor, el nivel y el umbral que lo fijó, más aportes y razones críticas. [`risk-explanation.mapper.ts:52`](../../app/src/modules/risk/mapper/risk-explanation.mapper.ts#L52)
- **BR-MON-019** Los pesos de las cuatro dimensiones deben sumar 100 (tolerancia 1e-6). [`risk-policy.schema.ts:48`](../../app/src/modules/risk/schemas/risk-policy.schema.ts#L48)
- **BR-MON-020** Máximo 100 reglas, indicador válido para su dimensión, sin umbrales duplicados y sin nivel `NO_DATA`. [`risk-policy.schema.ts:61`](../../app/src/modules/risk/schemas/risk-policy.schema.ts#L61)
- **BR-MON-021** Cambiar la política la reemplaza completa, encola los registros de periodos abiertos y audita, en una sola transacción. [`risk-policy.service.ts:33`](../../app/src/modules/risk/services/risk-policy.service.ts#L33)
- **BR-MON-022** `scope` es `global` o el id de una IES existente; sin política propia `local` es `null` (hereda). [`risk-policy.service.ts:23`](../../app/src/modules/risk/services/risk-policy.service.ts#L23)
- **BR-MON-023** Hay a lo sumo una alerta `OPEN` por beneficiario, tipo y periodo (índice único parcial). [`20261221190000_alert_followup/migration.sql:27`](../../app/prisma/tenant/migrations/20261221190000_alert_followup/migration.sql#L27)
- **BR-MON-024** Riesgo `HIGH` o `MODERATE`, o razón crítica, abre o actualiza la alerta `RISK_ESCALATION` del periodo. [`prisma-risk.dao.ts:322`](../../app/src/modules/risk/dao/prisma-risk.dao.ts#L322)
- **BR-MON-025** La alerta se vuelve a notificar solo si empeora el nivel o aparece una causa crítica nueva. [`prisma-risk.dao.ts:200`](../../app/src/modules/risk/dao/prisma-risk.dao.ts#L200)
- **BR-MON-026** Al recuperarse se cierran la alerta del periodo y las de periodos anteriores con `Overall risk decreased.` [`prisma-risk.dao.ts:328`](../../app/src/modules/risk/dao/prisma-risk.dao.ts#L328)
- **BR-MON-027** Una alerta de un periodo posterior impide duplicarla desde un periodo viejo; las anteriores se cierran como `Superseded by a later period.` [`prisma-risk.dao.ts:333`](../../app/src/modules/risk/dao/prisma-risk.dao.ts#L333)
- **BR-MON-028** Una alerta cerrada por una persona no se reabre salvo que el riesgo se recupere, suba o gane una causa crítica. [`prisma-risk.dao.ts:88`](../../app/src/modules/risk/dao/prisma-risk.dao.ts#L88)
- **BR-MON-029** Cerrar exige motivo; solo se cierra si está `OPEN` (409 si no); escribe historial y auditoría. [`risk-overview.service.ts:48`](../../app/src/modules/risk/services/risk-overview.service.ts#L48)
- **BR-MON-030** Un operador de IES solo ve y opera su IES; otra IES responde 404. [`risk-overview.service.ts:80`](../../app/src/modules/risk/services/risk-overview.service.ts#L80)
- **BR-MON-031** El barrido recorre cada 15 min las IES con esquema y no `INACTIVE`, sobre los periodos `OPEN`. [`alert-sweep.service.ts`](../../app/src/modules/notifications/alert-sweep.service.ts)
- **BR-MON-032** `CUTOFF_MISSING`: tras el plazo efectivo (el mayor entre `gradeDeadline` y la prórroga), ficha sin algún componente obligatorio `SUBMITTED`. [`alert-detection.service.ts:19`](../../app/src/modules/notifications/alert-detection.service.ts#L19)
- **BR-MON-033** `SELF_REPORT_MISSING`: beneficiario `ACTIVE` sin autorreporte en una ventana ya terminada y posterior a su admisión. [`prisma-alert-sweep.dao.ts:76`](../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L76)
- **BR-MON-034** Si la IES cerró el periodo, sus alertas de registros faltantes no se tocan. [`alert-detection.service.ts:17`](../../app/src/modules/notifications/alert-detection.service.ts#L17)
- **BR-MON-035** Las alertas abiertas sin causa vigente se cierran con `Resolved by the student record.` [`prisma-alert-sweep.dao.ts:113`](../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L113)
- **BR-MON-036** Una alerta cerrada por una persona después de surgir la causa no se vuelve a abrir. [`prisma-alert-sweep.dao.ts:154`](../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts#L154)
- **BR-MON-037** Solo se crean acciones en alertas `OPEN`. [`alert-actions.service.ts:71`](../../app/src/modules/alert-actions/alert-actions.service.ts#L71)
- **BR-MON-038** El responsable debe ser un usuario `ACTIVE` `ADMIN` o `IES_OPERATOR` de la IES de la alerta. [`prisma-alert-action.dao.ts:136`](../../app/src/modules/alert-actions/dao/prisma-alert-action.dao.ts#L136)
- **BR-MON-039** `CLOSED` fija `completedAt`; volver a `OPEN` lo borra. [`alert-actions.service.ts:145`](../../app/src/modules/alert-actions/alert-actions.service.ts#L145)
- **BR-MON-040** Crear y actualizar acciones se audita en la misma transacción (`STATUS_CHANGE` si cambia el estado). [`alert-actions.service.ts:113`](../../app/src/modules/alert-actions/alert-actions.service.ts#L113)
- **BR-MON-041** Una acción está vencida si está `OPEN` y su fecha límite es anterior a hoy en Colombia. [`alert-action.mapper.ts:25`](../../app/src/modules/alert-actions/mapper/alert-action.mapper.ts#L25)
- **BR-MON-042** Cada 60 s se anuncian hasta 25 alertas abiertas pendientes por IES a operadores activos de la IES y administradores activos. [`alert-notice.service.ts:26`](../../app/src/modules/notifications/alert-notice.service.ts#L26)
- **BR-MON-043** La alerta se marca notificada antes de enviar; cada correo se intenta 3 veces y, si no llega a nadie, la marca se quita para que un barrido posterior lo reintente. [`alert-notice.service.ts:31`](../../app/src/modules/notifications/alert-notice.service.ts#L31)
- **BR-MON-044** El correo de alerta incluye nombre del estudiante y tipo, nunca la razón. [`mail.service.ts:149`](../../app/src/modules/mail/mail.service.ts#L149)
- **BR-MON-045** Un recordatorio por ventana y tipo (`OPENING`, `CLOSING` en los últimos 3 días) a estudiantes `ACTIVE` con cuenta activa que no han enviado. Se registra al enviarse; si falla, se reintenta una hora después mientras la ventana siga abierta. [`alert-notice.service.ts:45`](../../app/src/modules/notifications/alert-notice.service.ts#L45)
- **BR-MON-046** Al abrir un periodo se envían los plazos a cada operador activo de IES no inactiva, en lotes de 10 y sin bloquear la respuesta. [`period-deadline-notifier.ts:26`](../../app/src/modules/notifications/period-deadline-notifier.ts#L26)
- **BR-MON-047** Solo beneficiarios `ACTIVE`; nivel y tendencia de la última evaluación por dimensión (por inicio de periodo y fecha de cálculo); sin evaluación es `NO_DATA`. [`prisma-risk-overview.dao.ts:125`](../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts#L125)
- **BR-MON-048** Orden: `HIGH`, `MODERATE`, `LOW`, `MINIMAL`, `NO_DATA`, luego nombre. [`prisma-risk-overview.dao.ts:159`](../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts#L159)
- **BR-MON-049** El alcance del usuario acota los datos: operador a su IES, estudiante a sí mismo; pedir otra IES responde 404. [`dashboard.service.ts:43`](../../app/src/modules/dashboard/dashboard.service.ts#L43)
- **BR-MON-050** Los agregados de riesgo usan una fila vigente por estudiante y dimensión. [`prisma-dashboard.dao.ts:32`](../../app/src/modules/dashboard/dao/prisma-dashboard.dao.ts#L32)
- **BR-MON-051** El operador exporta siempre su IES; una IES ajena o una referencia inexistente responde 404. [`report-export-request.service.ts:26`](../../app/src/modules/reports/services/report-export-request.service.ts#L26)
- **BR-MON-052** Un usuario solo puede tener una exportación `PENDING` o `RUNNING` (índice único parcial); la segunda responde 409. [`20261221090000_report_exports/migration.sql:10`](../../app/prisma/migrations/20261221090000_report_exports/migration.sql#L10)
- **BR-MON-053** Solo ve y descarga una exportación el mismo usuario, con el mismo rol e IES. [`prisma-report-export.dao.ts`](../../app/src/modules/reports/dao/prisma-report-export.dao.ts)
- **BR-MON-054** El archivo se descarga durante 24 h desde que terminó. [`prisma-report-export.dao.ts`](../../app/src/modules/reports/dao/prisma-report-export.dao.ts)
- **BR-MON-055** Antes de generar se revalida al solicitante: activo, mismo rol y, si es operador, misma IES. Si no, falla sin reintento ni correo. [`requester-access.ts:9`](../../app/src/modules/reports/rules/requester-access.ts#L9)
- **BR-MON-056** Hasta 3 intentos; espera de 60 s que se duplica. [`background-jobs.ts`](../../app/src/config/background-jobs.ts)
- **BR-MON-057** El arrendamiento dura 15 min; una ejecución caída se retoma o, agotados los intentos, pasa a `FAILED`. [`prisma-report-export.dao.ts`](../../app/src/modules/reports/dao/prisma-report-export.dao.ts)
- **BR-MON-058** Lectura, almacenamiento y auditoría `REPORT_EXPORT` ocurren en una transacción `REPEATABLE READ`; se audita el número de filas, no los datos. [`report-export-runner.service.ts:41`](../../app/src/modules/reports/services/report-export-runner.service.ts#L41)
- **BR-MON-059** Los textos nunca se escriben como fórmula: celdas `inlineStr` y apóstrofo ante `= + - @ TAB CR`. [`xlsx-writer.ts:58`](../../app/src/common/utils/xlsx-writer.ts#L58)
- **BR-MON-060** Los archivos `READY` con más de 24 h pasan a `EXPIRED` y se borra su contenido. [`prisma-report-export.dao.ts`](../../app/src/modules/reports/dao/prisma-report-export.dao.ts)
