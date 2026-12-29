# Volver a la versión anterior

Las migraciones no se deshacen.

- **La versión nueva no trajo migraciones:** poner la etiqueta anterior en `BDV_VERSION` (en `deploy/.env`) y ejecutar `docker compose up -d api worker tenant-migrator`.
- **Sí trajo migraciones:** además, [restaurar](restore.md) la copia hecha antes de actualizar.

Al terminar, comprobar `curl http://127.0.0.1:3000/health/ready`.
