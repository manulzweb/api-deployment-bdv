# Modelo de amenazas (STRIDE)

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Elaborado a partir del código. El proxy, TLS, la red y las copias de seguridad no están en el repositorio y son supuestos.

## Activos

Datos personales y académicos de becarios; indicadores de bienestar y autorreportes (sensibles); evidencias; decisiones de promoción y condonación; credenciales, sesiones y claves; bitácora.

## Actores

Anónimo de Internet; estudiante; operador de IES; supervisor; administrador; atacante con una cuenta comprometida; operador de infraestructura.

## Superficie de ataque

| Entrada                                                        | Autenticación       | Notas                               |
| -------------------------------------------------------------- | ------------------- | ----------------------------------- |
| `/api/v1/*` (131 operaciones más `csrf-token`)                 | JWT salvo 5 de auth | [matriz](endpoint-access-matrix.md) |
| `/api/auth/*`                                                  | cookie o ninguna    | fuera de los controles de Nest      |
| `/health`, `/api/docs` y `/api/auth/reference` (no producción) | ninguna             | -                                   |
| Subidas: evidencias (10 MiB), XLSX (2 MiB)                     | JWT                 | analizadores propios                |
| Enlaces por correo                                             | token               | -                                   |
| PostgreSQL, volumen de evidencias, SMTP                        | credenciales        | -                                   |

`/health` y `/api/v1/auth/*` completan las 6 operaciones públicas de openapi.json.

## Límites de confianza y flujo de datos

```mermaid
flowchart LR
  U["Navegador (no confiable)"]
  P["Proxy o balanceador (supuesto, fuera del repo)"]
  subgraph APP["Proceso API"]
    BA["better-auth /api/auth/*"]
    NEST["Nest /api/v1: guards, Zod, servicios"]
    W["Trabajos: riesgo, informes, barrido de alertas"]
  end
  DB[("PostgreSQL: public y un esquema por IES")]
  FS[("Volumen de evidencias")]
  SMTP["Servidor SMTP"]
  M["Migrador de IES"]
  U -->|"TB1: HTTPS"| P
  P --> BA
  P --> NEST
  NEST -->|"TB2: mismo rol de base"| DB
  BA --> DB
  W --> DB
  M -->|"DDL"| DB
  NEST -->|"TB3"| FS
  NEST -->|"TB4: TLS"| SMTP
  W --> SMTP
  SMTP -->|"enlaces con token"| U
```

## STRIDE

| ID  | Categoría    | Amenaza                                                | Controles                                | Brecha                                             |
| --- | ------------ | ------------------------------------------------------ | ---------------------------------------- | -------------------------------------------------- |
| T01 | Suplantación | Fuerza bruta o relleno de credenciales                 | scrypt, límite global                    | F-IAM-004, F-IAM-005, sin MFA                      |
| T02 | Suplantación | Uso de una sesión robada tras restablecer              | sesiones revocables                      | F-IAM-003                                          |
| T03 | Suplantación | Operador toma la cuenta de un estudiante               | auditoría del cambio                     | F-SEC-04                                           |
| T04 | Suplantación | CSRF de inicio de sesión                               | SameSite Lax, CORS                       | F-IAM-012                                          |
| T05 | Manipulación | Archivo con contenido activo entregado a la Secretaría | tipo, análisis, adjunto                  | F-CON-01, F-CON-02, F-SEC-01                       |
| T06 | Manipulación | Carreras sobre planes, periodos o notas                | bloqueos parciales, disparadores         | F-CON-04, F-INS-06, F-DB-003                       |
| T07 | Manipulación | Horas de condonación autodeclaradas                    | revisión y cierre por ADMIN              | F-CON-06                                           |
| T08 | Manipulación | Acceso directo a la base                               | bitácora de solo inserción               | F-DB-001                                           |
| T09 | Repudio      | Cambio sin rastro                                      | auditoría transaccional en la mayoría    | F-IAM-008, F-SEC-03                                |
| T10 | Repudio      | Descarga de datos sin registro                         | evidencias auditadas                     | F-MON-003, F-STS-004                               |
| T11 | Divulgación  | Bienestar visible a roles sin permiso                  | permisos y visibilidad                   | F-MON-002, F-STS-005, F-TRK-011                    |
| T12 | Divulgación  | Enumeración de personas y registros                    | 404 fuera de alcance, respuesta genérica | F-BEN-001, F-SEC-07, F-IAM-007                     |
| T13 | Divulgación  | Lectura entre IES (BOLA)                               | ScopeService y esquemas                  | no se encontró vía; aislamiento solo de aplicación |
| T14 | Denegación   | Inundación de peticiones rechazadas                    | -                                        | F-SEC-02                                           |
| T15 | Denegación   | Agotar cuota anónima compartida                        | -                                        | F-SEC-06, F-IAM-005                                |
| T16 | Denegación   | Ocupar el semáforo de subidas o llenar el disco        | 8 simultáneas, 60/min                    | F-CON-08, F-CON-09                                 |
| T17 | Denegación   | Informes o exportaciones grandes, pérdida de eventos   | cola con reintentos, cursores            | F-MON-014, F-INS-08                                |
| T18 | Elevación    | Cambiar rol desde el cliente                           | `input: false`, rol desde base           | sin brecha encontrada                              |
| T19 | Elevación    | Inyección SQL                                          | parametrización                          | sin brecha encontrada en la revisión               |
| T20 | Elevación    | Dependencia o acción de CI comprometida                | lockfile, escáneres                      | F-PLT-026                                          |

## Fuera del alcance de este análisis

Frontend, infraestructura de despliegue, gestión de copias, respuesta a incidentes y requisitos legales de protección de datos.
