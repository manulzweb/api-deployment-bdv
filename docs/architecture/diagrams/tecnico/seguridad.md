# Seguridad

Límites de confianza, sesión y filtros de una petición. El detalle está en [`docs/security/`](../../../security/README.md).

## Límites de confianza

```mermaid
flowchart LR
  subgraph z0["No confiable"]
    nav["Navegador"]
  end
  subgraph z1["Borde · fuera del repositorio"]
    px["Proxy con TLS"]
  end
  subgraph z2["Proceso de la API"]
    v1["/api/v1<br/>controles de Nest"]
    ba["/api/auth/*<br/>solo controles de Better Auth"]
  end
  subgraph z3["Red interna"]
    db[("PostgreSQL")]
    rd[("Redis")]
    ar[("Archivos privados")]
  end
  subgraph z4["Externo"]
    sm["SMTP"]
  end
  subgraph z5["Privilegiado"]
    mi["tenant-migrator<br/>dueño de la base"]
  end

  nav ==>|"HTTPS"| px
  px ==>|"IP según TRUST_PROXY_HOPS"| v1
  px ==> ba
  v1 ==>|"rol sin DDL"| db
  ba ==>|"rol sin DDL"| db
  v1 ==>|"usuario con ACL"| rd
  v1 ==> ar
  v1 ==>|"nombre, correo y enlaces"| sm
  mi ==>|"DDL"| db
```

Cada flecha gruesa cruza un límite. El proxy y la red de producción son supuestos: no se describen en este repositorio.

## Sesión: inicio, renovación y cierre

```mermaid
sequenceDiagram
  autonumber
  actor U as Navegador
  participant A as API
  participant R as redis-security
  participant D as PostgreSQL

  U->>A: POST /api/v1/auth/login
  A->>R: cuenta el intento por correo y por IP
  alt demasiados intentos
    A-->>U: 429 con Retry-After
  else permitido
    A->>D: verifica la contraseña y que la cuenta esté ACTIVE
    A->>D: crea la sesión
    A-->>U: 200 y cookie de sesión
  end

  U->>A: POST /api/v1/auth/refresh (cookie)
  A->>D: busca la sesión
  A-->>U: JWT EdDSA de 10 minutos, sin rol

  U->>A: petición con Authorization: Bearer
  A->>R: ¿contexto del usuario en caché?
  opt no está en caché
    A->>D: lee sesión, estado y rol
  end
  A-->>U: respuesta, o 401 si la sesión ya no vale

  U->>A: POST /api/v1/auth/logout (cookie)
  A->>R: invalida el contexto del usuario
  A->>D: elimina la sesión
  A-->>U: 204
```

- Intentos de inicio de sesión en 15 minutos: 3 fallos por correo y 300 peticiones por IP. Desde 30 fallos por IP, cada intento espera más. Si Redis falla, se cuentan en PostgreSQL.
- Restablecer la contraseña cierra todas las sesiones de la cuenta.

## Filtros de una petición

```mermaid
flowchart TB
  r(["Petición a /api/v1"]) --> h["Helmet, CORS y cookies"]
  h --> cs{"¿CSRF válido<br/>o ruta exenta?"}
  cs -->|"no"| e1["403"]
  cs -->|"sí"| pu{"¿Ruta pública?"}
  pu -->|"no"| au{"¿JWT, sesión<br/>y cuenta válidos?"}
  au -->|"no"| e2["401"]
  au -->|"sí"| pe{"¿El rol tiene<br/>el permiso?"}
  pe -->|"no"| e3["403"]
  pe -->|"sí"| th{"¿Dentro del límite<br/>de peticiones?"}
  pu -->|"sí"| th
  th -->|"no"| e4["429"]
  th -->|"sí"| zo{"¿Entrada válida?<br/>Zod"}
  zo -->|"no"| e5["400"]
  zo -->|"sí"| al{"¿Dentro de su<br/>institución o ficha?"}
  al -->|"no"| e6["404"]
  al -->|"sí"| ru{"¿El estado<br/>lo permite?"}
  ru -->|"no"| e7["409, o 403 si es por rol"]
  ru -->|"sí"| ok["Guarda el cambio<br/>y la bitácora"]
```

El límite general es de 120 peticiones por minuto por cuenta y 100 por segundo por IP anónima.
