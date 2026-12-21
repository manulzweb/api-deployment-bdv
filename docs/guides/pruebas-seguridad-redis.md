# Cómo probar seguridad y Redis

Para la rama `fix/security-audit` en local, con la API en `http://localhost:3001`. Los resultados
esperados salen de ejecutar estas pruebas el 21/12/2026 (salvo las marcadas «a mano»).

## 0. Preparar la terminal

Desde la raíz del repositorio, con `bash`:

```sh
docker compose up -d --build --remove-orphans
B=http://localhost:3001
O=http://localhost:5173
P=$(grep -E '^SEED_PASSWORD=' .env | cut -d= -f2- | tr -d "\"'")

entrar() {
  curl -s -c /tmp/bdv.jar -b /tmp/bdv.jar -o /dev/null -H "origin: $O" \
    -H 'content-type: application/json' \
    -d "{\"email\":\"admin@example.com\",\"password\":\"$P\"}" $B/api/v1/auth/login
  TOKEN=$(curl -s -b /tmp/bdv.jar -X POST -H "origin: $O" $B/api/v1/auth/refresh \
    | sed -E 's/.*"token":"([^"]+)".*/\1/')
  CSRF=$(curl -s -b /tmp/bdv.jar -c /tmp/bdv.jar $B/api/v1/csrf-token \
    | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
}
estado() { curl -s -o /dev/null -w '%{http_code} ' "$@"; }
entrar
```

El token dura 10 minutos; si ves `401`, repite `entrar`. Tras el `up`, espera a que
`curl -s $B/health/ready` responda antes de la primera vez: la API aplica migraciones al arrancar.

## 1. Estado de la API

```sh
curl -s $B/health/ready; echo
```

Esperado: `{"status":"ok","redis":{"cache":"up","security":"up"}}`

## 2. Límite de login (3 fallos cada 15 minutos)

```sh
for i in 1 2 3 4; do
  estado -H "origin: $O" -H 'content-type: application/json' \
    -d '{"email":"prueba1@example.com","password":"mala-clave-123"}' $B/api/v1/auth/login
done; echo
```

Esperado: `401 401 401 429`, con cabecera `Retry-After`. Usa un correo distinto cada vez que repitas
la prueba. La cuenta `admin@example.com` no se bloquea por esto.

## 3. Entradas cerradas

```sh
estado -d 'email=a@b.co&password=x' $B/api/v1/auth/login
estado -b /tmp/bdv.jar -H "origin: $O" -H 'content-type: application/json' \
  -d '{"name":"x"}' $B/api/auth/update-user; echo
```

Esperado: `415 404` (el login solo acepta JSON; `update-user` está deshabilitado).

## 4. Límite general (120 por minuto y usuario)

```sh
for i in $(seq 1 125); do
  curl -s -o /dev/null -w '%{http_code}\n' -H "authorization: Bearer $TOKEN" $B/api/v1/auth/me
done | sort | uniq -c
```

Esperado: 120 con `200` y el resto `429`. Esa cuota es del usuario `admin@example.com`: hasta unos
2 minutos después, cualquier petición suya (también las de las pruebas 5 a 9) puede dar `429`. Espera
antes de seguir.

## 5. Caché

```sh
for u in dashboard/analytics condonation-plans/activity-catalog grading-models; do
  estado -H "authorization: Bearer $TOKEN" $B/api/v1/$u
done; echo
docker compose exec -T redis-cache redis-cli --user bdv --scan --pattern 'bdv:*'
```

Esperado: `200 200 200` y tres claves: `…:cache:dashboard:…`, `…:cache:activity-catalog:…` y
`…:cache:grading-models:…`.

A mano: el tablero puede tardar hasta 60 s y el catálogo hasta 15 minutos en reflejar un cambio. Un
modelo de calificación creado o publicado aparece en la lista al momento.

## 6. Redis protegido

```sh
docker compose exec -T redis-security redis-cli --user bdv flushall
docker compose ps --format '{{.Service}} {{.Ports}}' | grep redis
```

Esperado: `NOPERM User bdv has no permissions to run the 'flushall' command`, y las dos instancias con
`6379/tcp` sin `127.0.0.1:…` delante (no publicadas).

## 7. La sesión en caché se corta al momento

```sh
entrar
estado -H "authorization: Bearer $TOKEN" $B/api/v1/auth/me
estado -b /tmp/bdv.jar -X POST -H "origin: $O" -H "X-CSRF-Token: $CSRF" $B/api/v1/auth/logout
estado -H "authorization: Bearer $TOKEN" $B/api/v1/auth/me; echo
```

Esperado: `200 204 401`, sin esperar los 30 s de la caché.

A mano: con otro usuario conectado, desactívalo o cámbiale el rol desde administración. Su siguiente
petición responde `401` o ya con el rol nuevo.

## 8. Importación sin duplicados

Descarga la plantilla, llénala con **un** estudiante y guárdala como `/tmp/estudiante.xlsx`:

```sh
entrar
curl -s -o /tmp/plantilla.xlsx -H "authorization: Bearer $TOKEN" $B/api/v1/beneficiaries/import/template
CLAVE=$(cat /proc/sys/kernel/random/uuid)
importar() {
  curl -s -w ' [%{http_code}]\n' -b /tmp/bdv.jar -H "origin: $O" -H "authorization: Bearer $TOKEN" \
    -H "X-CSRF-Token: $CSRF" -H "Idempotency-Key: $2" \
    -F "file=@$1" $B/api/v1/beneficiaries/import
}
importar /tmp/estudiante.xlsx $CLAVE
importar /tmp/estudiante.xlsx $CLAVE
```

| Prueba                                                               | Esperado                                                   |
| -------------------------------------------------------------------- | ---------------------------------------------------------- |
| Primer envío                                                         | `200`, `importedRows: 1` (a mano)                          |
| Segundo envío, misma clave                                           | `200` con el mismo resultado; no se crea otro estudiante   |
| Misma clave con otro archivo (`importar /tmp/plantilla.xlsx $CLAVE`) | `422`                                                      |
| `importar /tmp/estudiante.xlsx no-es-uuid`                           | `400`                                                      |
| Clave nueva con el mismo archivo                                     | `200`, la fila sale rechazada por correo ya usado (a mano) |

Las claves del JSON pueden salir en otro orden al repetir; el contenido es el mismo.

## 9. Redis caído

```sh
docker compose stop redis-cache redis-security
for i in 1 2 3 4; do
  estado -H "origin: $O" -H 'content-type: application/json' \
    -d '{"email":"caida1@example.com","password":"mala-clave-123"}' $B/api/v1/auth/login
done; echo
curl -s $B/health/ready; echo
entrar; estado -H "authorization: Bearer $TOKEN" $B/api/v1/dashboard/analytics; echo
docker compose start redis-cache redis-security; sleep 8
curl -s $B/health/ready; echo
docker compose logs api | grep -E 'Degraded|Recovered' | tail -4
```

Esperado, en orden:

1. `401 401 401 429`: el límite sigue, contado en PostgreSQL.
2. `"redis":{"cache":"down","security":"down"}` con `status: ok`.
3. `200`: la API sigue funcionando.
4. Tras arrancar Redis, las dos en `up`.
5. En el log, `Degraded` y luego `Recovered`.

## 10. La API sin permisos de esquema

```sh
docker compose exec -T db sh -c 'psql -p "$PGPORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
  "select rolname, rolsuper, rolcreatedb, rolcreaterole from pg_roles where rolname = '\''bdv_app'\''"'
```

Esperado: `bdv_app|f|f|f`.
