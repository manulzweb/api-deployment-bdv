# Datos de demostración de La Beca de tu Vida

> Referencia histórica. Consulta la [demo vigente](demo-2026.md). Las cuentas y los datos de este recorrido ya no se crean al arrancar.


La [API local](http://localhost:3000/health) quedó conectada a la base `bdv_demo_20261217`. La base anterior se conservó. La demo incluye 183 becarios, 20 programas, cuatro modelos de calificación y un operador por universidad.

## Recorrido para el 17 de diciembre de 2026

Entra con `admin@example.com` y la contraseña local `SEED_PASSWORD` de `.env`. La misma contraseña sirve para los demás perfiles. Los correos de acceso son ficticios. Los contactos de las IES son oficinas institucionales públicas. No envíes mensajes ni uses los teléfonos de los estudiantes.

1. Abre las cuatro IES activas. Revisa el contacto, el NIT y la asignación de modelo. Para mostrar la creación sin alterar las cifras, abre el formulario y cancela antes de guardar. La carga crea directamente las IES en PostgreSQL y no fabrica eventos de auditoría.
2. En programas comprueba 20 en total, 12 activos, 8 inactivos y 183 beneficiarios. Las jornadas y la disponibilidad dentro de la beca son simuladas.
3. Filtra los 112 becarios activos y los 71 aplazados, suspendidos, retirados o con pérdida del beneficio. Solo los activos tienen seguimiento abierto y acceso. Los demás conservan su historial.
4. Compara los periodos cerrados 2025-2 y 2026-1 con 2026-2 abierto y 2027-1 programado. El plazo ordinario termina el 20 de diciembre en Colombia. La CUC tiene prórroga.
5. Entra con cada operador para comprobar el alcance. Usa `supervisor@example.com` para supervisión, `beca.uninorte.1@example.com` para el perfil estudiantil y `beca.uninorte.4@example.com` para mostrar el rechazo de una cuenta inactiva.

| IES           | Operador                      | Becarios | Activos |  Otros |
| ------------- | ----------------------------- | -------: | ------: | -----: |
| Norte         | operator.uninorte@example.com |       57 |      35 |     22 |
| Simón Bolívar | operator.unisimon@example.com |       49 |      30 |     19 |
| Libre         | operator.unilibre@example.com |       36 |      22 |     14 |
| Costa         | operator.cuc@example.com      |       41 |      25 |     16 |
| **Total**     |                               |  **183** | **112** | **71** |

La base contiene 366 seguimientos cerrados y 112 abiertos, con notas, materias, inglés, bienestar, autorreportes, riesgos, alertas, tareas, entrevistas, promociones y planes de condonación. La disponibilidad de pantallas depende del cliente y de las rutas implementadas. Las evidencias solo tienen metadatos, sin archivos descargables.

## Verificación y alcance

Se comprobaron los accesos y los KPI directamente en la API. Cada operador vio cinco programas de su institución. La cuenta inactiva recibió un 401. Pasaron 89 pruebas E2E y 24 de integración relacionadas. Los cambios quedaron locales, pendientes de publicación en GitHub.

Las cuatro universidades figuran en la [convocatoria distrital](https://www.sedbaq.com.co/educacionsuperior/index.php/enterate/convocatorias/abierta-la-convocatoria-2027-de-la-beca-de-tu-vida-para-jovenes-de-barranquilla). Se consultaron sus NIT, contactos, teléfonos, sitios web y la duración de los programas. Las ponderaciones de Uninorte son ilustrativas. Consulta las [fuentes por universidad y las instrucciones de carga](../../specs/seeders.md).
