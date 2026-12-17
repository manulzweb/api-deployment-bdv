# Datos de demostración de La Beca de tu Vida

## Recorrido para el 17 de diciembre de 2026

Entra con `admin@example.com` y la contraseña local `SEED_PASSWORD` de `.env`. La misma contraseña sirve para los demás perfiles. Los correos de acceso son ficticios. Los contactos de las IES son oficinas institucionales públicas. No envíes mensajes ni uses los teléfonos de los estudiantes.

1. Abre las cuatro IES activas. Revisa el contacto, el NIT y la asignación de modelo. Para mostrar la creación sin alterar las cifras, abre el formulario y cancela antes de guardar. La carga crea directamente las IES en PostgreSQL y no fabrica eventos de auditoría.
2. En programas comprueba 20 en total, 12 activos, 8 inactivos y 183 beneficiarios. Las jornadas y la disponibilidad dentro de la beca son simuladas.
3. Filtra los 112 becarios activos y los 71 aplazados, suspendidos, retirados o con pérdida del beneficio. Solo los activos tienen seguimiento abierto y acceso. Los demás conservan su historial.
4. Compara los periodos cerrados 2025-2 y 2026-1 con 2026-2 abierto y 2027-1 programado. El plazo ordinario termina el 20 de diciembre en Colombia. La CUC tiene prórroga.
5. Entra con cada operador para comprobar el alcance. Usa `supervisor@example.com` para supervisión, `beca.uninorte.1@example.com` para el perfil estudiantil y `beca.uninorte.4@example.com` para mostrar el rechazo de una cuenta inactiva.

| IES           | Operador                      | Becarios | Activos | Otros |
| ------------- | ----------------------------- | -------: | ------: | ----: |
| Norte         | operator.uninorte@example.com |       57 |      35 |    22 |
| Simón Bolívar | operator.unisimon@example.com |       49 |      30 |    19 |
| Libre         | operator.unilibre@example.com |       36 |      22 |    14 |
| Costa         | operator.cuc@example.com      |       41 |      25 |    16 |

La base contiene 366 seguimientos cerrados y 112 abiertos, con notas, materias, inglés, bienestar, autorreportes, riesgos, alertas, tareas, entrevistas, promociones y planes de condonación. La disponibilidad de pantallas depende del cliente y de las rutas implementadas. Las evidencias solo tienen metadatos, sin archivos descargables.

## Fuentes y supuestos

Las cuatro IES figuran en la [convocatoria distrital](https://www.sedbaq.com.co/educacionsuperior/index.php/enterate/convocatorias/abierta-la-convocatoria-2027-de-la-beca-de-tu-vida-para-jovenes-de-barranquilla). Los enlaces de cada programa indican su duración en semestres. La escala es de 0 a 5, con aprobación desde 3,0. El umbral de riesgo de 3,3 es de la demo. Las ponderaciones representan escenarios de pregrado y pueden variar por curso o modalidad.

### Universidad del Norte

[NIT](https://guayacan02.uninorte.edu.co/4PL1CACI0N35/normatividad_interna/upload/File/rte/5_Certificacion_Revisor_Fiscal_Permanencia_RTE.pdf#page=1) · [Contacto](https://www.uninorte.edu.co/web/bienestar-y-vida-universitaria/uninorte-te-espera) · [Reglamento](https://www.uninorte.edu.co/reglamento_estudiantil)

El reglamento confirma el mínimo aprobatorio. Los pesos 25 %, 35 % y 40 % son ilustrativos.

- [Derecho](https://www.uninorte.edu.co/web/derecho) · 10 semestres
- [Psicología](https://www.uninorte.edu.co/web/psicologia) · 10 semestres
- [Ingeniería Industrial](https://www.uninorte.edu.co/web/ingenieria-industrial) · 10 semestres
- [Contaduría Pública](https://www.uninorte.edu.co/web/contaduria-publica) · 8 semestres
- [Ingeniería de Sistemas](https://www.uninorte.edu.co/documents/15954508/53228406/C-30887_EI_MERPRE_VOW_Ing-Sistemas.pdf/4a9e837a-3b4b-289f-4bc7-440506947835#page=1) · 10 semestres

### Universidad Simón Bolívar

[NIT](https://www.unisimon.edu.co/showimagen/showpdf/2025_memoria_ecomomica.pdf#page=8) · [Contacto](https://www.unisimon.edu.co/pregrados/administracion-de-empresas/barranquilla) · [Reglamento](https://www.unisimon.edu.co/showimagen/showpdf/centrodocumentos/20231005090624_0.pdf#page=54)

Dos parciales del 30 % y un final del 40 %.

- [Derecho](https://www.unisimon.edu.co/en/pregrados/derecho-acreditado/barranquilla) · 9 semestres
- [Psicología](https://mercadeo.unisimon.edu.co/psicologia/) · 9 semestres
- [Ingeniería Industrial](https://unisimon.edu.co/pregrados/ingenieria-industrial-acreditado/barranquilla) · 9 semestres
- [Contaduría Pública](https://mercadeo.unisimon.edu.co/contaduria-publica/) · 9 semestres
- [Ingeniería de Sistemas](https://www.unisimon.edu.co/pregrados/ingenieria-de-sistemas-acreditado/barranquilla) · 9 semestres

### Universidad Libre

[NIT](https://www.unilibre.edu.co/wp-content/uploads/2025/12/INVITACION-N%C2%B005-2025-OUTSOURCING-CONTABLE-IN-HOUSE-A-NIVEL-NACIONAL.pdf#page=3) · [Contacto](https://portal.unilibre.edu.co/barranquilla/wp-content/uploads/sites/10/2025/02/SERVICIOS-DERECHO.pdf#page=4) · [Reglamento](https://www.unilibre.edu.co/wp-content/uploads/2025/01/Acuerdo-2-06-Reglamento-Estudiantil.-Modificado-7-06-7-09-1-12-3-14-1-15-1-16-2-21-1-22-2-25-4-25.pdf#page=20)

Dos parciales del 30 % y un final del 40 %.

- [Derecho](https://www.unilibre.edu.co/pregrados/derecho-barranquilla) · 10 semestres
- [Medicina](https://www.unilibre.edu.co/pregrados/medicina-barranquilla/) · 12 semestres
- [Ingeniería Industrial](https://www.unilibre.edu.co/pregrados/ingenieria-industrial-barranquilla) · 8 semestres
- [Contaduría Pública](https://www.unilibre.edu.co/pregrados/contaduria-publica-barranquilla/) · 8 semestres
- [Ingeniería de Sistemas](https://www.unilibre.edu.co/pregrados/ingenieria-de-sistemas-barranquilla/) · 8 semestres

### Universidad de la Costa

[NIT](https://www.cuc.edu.co/wp-content/uploads/2026/02/R_023448_28112025.pdf#page=6) · [Contacto](https://www.cuc.edu.co/wp-content/uploads/2022/06/Actualizacion-de-Datos.pdf#page=10) · [Reglamento](https://www.cuc.edu.co/wp-content/uploads/2026/10/AC-No.-CD-723-MODIFICACION-REGLAMENTO-ESTUDIANTIL.pdf#page=39)

Tres cortes del 30 % y una evaluación de competencias genéricas del 10 %.

- [Derecho](https://www.cuc.edu.co/derecho) · 10 semestres
- [Psicología](https://www.cuc.edu.co/psicologia) · 10 semestres
- [Ingeniería Industrial](https://www.cuc.edu.co/ingenieria-industrial) · 8 semestres
- [Contaduría Pública](https://www.cuc.edu.co/contaduria-publica) · 8 semestres
- [Ingeniería de Sistemas](https://www.cuc.edu.co/course/ingenieria-de-sistemas) · 10 semestres

## Carga y aislamiento

En desarrollo, Docker Compose usa `API_POSTGRES_DB` si está definida y en otro caso usa `POSTGRES_DB`. Para esta demo se creó `bdv_demo_20261217` sobre el servidor local existente. Para regresar a la base anterior, retira la variable de la API y usa la versión anterior del seed antes de reiniciar. Evita ejecutar la nueva carga sobre una base con el catálogo antiguo. Usa una base nueva y migrada.

Con `NODE_ENV` en `development` o `test`, `DATABASE_URL` configurada y `SEED_PASSWORD` de ocho caracteres o más, ejecuta `npm run seed` desde `app/`. El proceso carga las tablas públicas, crea el administrador y el supervisor, migra los esquemas y completa el historial. Sin contraseña válida, Compose solo carga el catálogo y los beneficiarios. El script no sobrescribe contraseñas ni elimina datos al reiniciar.

La prueba `npm run test:integration -- test/seeds.integration-spec.ts` utiliza un PostgreSQL desechable. Las pruebas de restricciones usan un conjunto mínimo aislado en `test/support/database-fixture.ts` que solo admite `NODE_ENV=test`.

## Autorreportes (HU-14)

- `01-public.sql` pone una escala de **DEMOSTRACIÓN** (0 a 4, Q17 inversa) solo en las opciones con `score` nulo, así que nunca pisa una escala aprobada. También crea la versión `sim-form-2` (las 26 preguntas con su copia de textos, opciones y puntajes, y bandas de demostración); `sim-form-1` queda como versión antigua.
- `02-tenant.sql` da autorreporte a todos los seguimientos cerrados y, en el periodo abierto (`sim-period-2026-2`), a los que tienen menos del 95 % de asistencia. Los de periodos cerrados usan el formato antiguo (JSON); los del periodo abierto, una fila por respuesta en `sim-form-2`, con respuestas sintéticas y la tendencia calculada como la API, con los puntajes de la copia de `sim-form-2`. Solo pone tendencia a sus reportes `sim-track-…` que no la tienen: volver a ejecutarlo no cambia tendencias guardadas.
- La escala y las bandas de demostración no son las oficiales: están pendientes de aprobación (`specs/features/self-reports/spec.md`, escala propuesta).
