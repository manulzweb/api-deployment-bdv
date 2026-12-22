# Retiro de los datos de demostración

- Docker Compose aplica las migraciones sin crear usuarios ni registros de ejemplo.
- Se retiraron el comando de carga de Prisma y los dos archivos SQL de demostración.
- La prueba de reportes utiliza una base temporal aislada.

## Demo 2026

- Se añadió una carga manual con dos escenarios independientes, seis instituciones y ocho periodos.
- Se generan expedientes, archivos de evidencia y reportes Excel con verificación de consistencia.
- Se documentaron el recorrido por perfiles y el reinicio exclusivo del histórico.
