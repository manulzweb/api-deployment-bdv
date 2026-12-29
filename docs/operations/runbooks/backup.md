# Copia de seguridad

En el servidor, desde `deploy/`:

```sh
sudo ./scripts/backup/backup.sh /var/backups/bdv
```

Copia la base y los archivos; `backup-db.sh` y `backup-volumes.sh` hacen cada parte por separado.

1. Comprobar que termina con `Backup ready` en las dos copias.
2. Con `BACKUP_REMOTE` en `.env`, comprobar que aparece `Uploaded to`.
3. Redis no se copia.

Programación, retención y envío con rclone: [guía de `deploy/`](../../../deploy/README.md#copias-de-seguridad).
