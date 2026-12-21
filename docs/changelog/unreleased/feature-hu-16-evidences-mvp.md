# feature/hu-16-evidences-mvp

- Evidencias por estudiante y periodo (PDF, DOCX, JPG, JPEG y PNG): carga, descarga, versiones y revisión, con archivos en el volumen `evidence_data`.
- Acta de cierre de la condonación y planes de mejora cuando no hay promoción.
- Versiones del modelo de calificación y frecuencia del seguimiento de bienestar.
- Reportes institucionales en Excel generados en segundo plano (`/report-exports`) y desglose de riesgo en el dashboard.
- El NIT de una IES solo admite letras, dígitos, puntos y guiones, porque nombra su carpeta de archivos.
- Cada IES tiene una carpeta con su NIT, creada al registrarla; con archivos dentro, el NIT no cambia.
- Las rutas de evidencias admiten 60 peticiones por minuto y cuenta.
- Una IES nueva recibe su esquema sin intervención: servicio `tenant-migrator` de Docker Compose. Mientras migra, la API responde que la IES no está lista.
- El catálogo de actividades de condonación se carga por migración, también en producción.
- Al promover, la ficha abierta del periodo siguiente toma el semestre nuevo.
- Dos reemplazos simultáneos de una evidencia ya no pueden obtener el mismo número de versión.
- El plan de condonación deja de pedir `objectives`, y su texto libre `description` pasa a llamarse `observations` (opcional). La columna antigua se conserva.
