# Infraestructura

Del cambio en el código al entorno que corre.

## Integración continua y despliegue

```mermaid
flowchart TB
  subgraph gh["GitHub"]
    direction LR
    pr["Pull request"] --> chk["commit-validation<br/>quality-gate<br/>security · codeql"]
    chk --> dev["develop"]
    dev --> son["sonarqube"]
    dev -->|"pull request"| mai["main"]
    mai --> tag["Tag vX.Y.Z"] --> rel["release<br/>crea la release de GitHub"]
  end

  subgraph srv["Servidor con Docker"]
    direction LR
    px["Proxy con TLS<br/>supuesto"] --> api["api"]
    mig["migrate y tenant-migrator<br/>etapa migrate"] --> db[("db<br/>postgres:16-alpine")]
    api --> db
    api --> rc[("redis-cache<br/>128 MB")]
    api --> rs[("redis-security<br/>con volumen")]
    api --> vol[("evidence_data<br/>report_data")]
  end

  gh -.->|"main: despliegue manual o de la plataforma"| srv
```

- **El repositorio no publica imágenes ni despliega.** La flecha punteada no está automatizada aquí.
- `deploy/compose/docker-compose.dev.yml` es de desarrollo: usa la etapa `dev`, migra al arrancar la API y solo publica puertos en `127.0.0.1`. Producción usa [`deploy/`](../../../deploy/README.md), con la etapa `runtime`.
- Que una comprobación impida fusionar depende de la protección de ramas de GitHub, que no se guarda en el repositorio.

Más detalle: [despliegue](../../infrastructure/deployment.md), [entornos](../../infrastructure/environments.md) y [CI/CD](../../infrastructure/ci-cd.md).
