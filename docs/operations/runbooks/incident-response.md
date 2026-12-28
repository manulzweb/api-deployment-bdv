# Respuesta a un incidente

Desde `deploy/`.

## Ver qué pasa

```sh
docker compose ps -a
docker compose logs --tail 100 api worker migrate
curl http://127.0.0.1:3000/health/ready
```

## Según el síntoma

| Síntoma                          | Revisar                                                       |
| -------------------------------- | ------------------------------------------------------------- |
| La API no responde               | Logs de `api` y `migrate`; que la base acepte la conexión     |
| No llegan reportes ni alertas    | Logs de `worker` y estado de `redis-security`                 |
| No llegan correos                | Variables `SMTP_*` y logs                                     |
| Sospecha de acceso no autorizado | Bitácora de auditoría; rotar las claves de `.env` y reiniciar |

Si hay que volver atrás, ver [rollback](rollback.md). Las vulnerabilidades se reportan según la [política de seguridad](../../../SECURITY.md).
