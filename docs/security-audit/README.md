# Auditorías de seguridad

> **CONFIDENCIAL.** Describen debilidades de seguridad de un sistema en uso. **No publicar en un repositorio público.**

Cada auditoría vive en su propia carpeta con la fecha en que se hizo (`AAAA-MM-DD`). Las versiones anteriores no se editan: una auditoría nueva se añade como carpeta nueva.

## Versiones

| Versión | Fecha      | Alcance                                                                                                         | Ramas y commits auditados               | Punto de entrada                             |
| ------- | ---------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------- | -------------------------------------------- |
| 1       | 2026-12-22 | Backend completo: autenticación, API, base de datos, lógica de negocio, privacidad, infraestructura y DevSecOps | `main` @`4c8631c`, `develop` @`f967dee` | [2026-12-22/README.md](2026-12-22/README.md) |

## Reglas para las versiones nuevas

1. **Una carpeta por auditoría**, con la fecha en el nombre y su propio `README.md` como punto de entrada.
2. **No se repiten los problemas de versiones anteriores.** Una versión nueva solo documenta hallazgos que descubre de nuevo.
3. **Excepción:** un problema anterior solo se menciona si cambia (por ejemplo, se corrige, empeora o se descubre una variante distinta). En ese caso se enlaza al hallazgo original de la versión donde se registró, sin copiarlo.
4. Cada versión indica las ramas y los commits auditados, para saber a qué código se refiere.
5. Se añade una fila a la tabla de arriba.
