# refactor/api-hot-paths

- La demo de La Beca de tu Vida incluye cuatro IES, veinte programas y 183 becarios con distintos estados, notas e historial. La API puede usar una base separada mediante `API_POSTGRES_DB`.
- Los directorios permiten separar beneficiarios activos, estudiantes inactivos y personal. La ordenación se aplica antes de paginar.
- Los periodos compartidos incorporan cortes por modelo y excepciones por institución. El plazo de notas debe ser posterior al fin del periodo. La migración `20261217010000_period_grade_deadline` conserva las fechas históricas.
- Los modelos nuevos y editados usan mínimo cero, máximo hasta diez, umbral igual a la nota aprobatoria y hasta cinco reglas de cada tipo.

- El supervisor puede consultar Estudiantes, Beneficiarios, fichas y estadísticas de todas las IES. No puede registrar, editar, cambiar estados, validar Excel ni importar beneficiarios. Conserva sus otros permisos. GET de listado y ficha usan `students:view`. Las escrituras mantienen `students:manage`.

- Se documentó la etiqueta del dashboard en OpenAPI y se actualizaron las pruebas de invitación para leer el token de la URL enviada por correo.
