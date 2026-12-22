# UC-158 · Ver el semáforo de estudiantes

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- Actores: ADMIN, SUPERVISOR, IES_OPERATOR
- Permisos: `students:view`
- Precondiciones: Sesión válida.
- Funcionalidad: [Semáforo de estudiantes](../../features/monitoring/student-risk-board.md)

## Escenarios

### Feliz

- **Given** estudiantes activos
- **When** consulta
- **Then** 200 ordenado por riesgo

### Filtro inválido

- **Given** `level=URGENT`
- **When** consulta
- **Then** 400

## Endpoints

- [`GET /api/v1/dashboard/students`](../../features/monitoring/student-risk-board.md#get-students)
