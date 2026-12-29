# 7. Seguridad

Revisión defensiva del código, sin ataques ni pruebas contra sistemas. **No se confirmó ninguna ruta que permita ver datos de otra universidad.** La matriz de las 139 rutas está en [route-matrix.md](route-matrix.md).

## Controles que funcionan

- Acceso denegado por defecto: las 139 rutas declaran quién puede entrar.
- El JWT solo lleva identidad; rol y alcance se consultan en el servidor.
- Límite de intentos en ambas vías de acceso, con respaldo en PostgreSQL.
- Auditoría que no se puede modificar, protegida por triggers.
- Usuario de base de datos sin permiso para cambiar la estructura.
- Producción rechaza claves públicas conocidas.

## Límites de confianza

Navegador a API, por dos vías: `/api/v1` con todos los controles y `/api/auth` directo a la librería (ARCH-010). Después, proxy a API, API a PostgreSQL y Redis, archivos subidos y SMTP.

## Hallazgos

ARCH-009, 010, 011, 022, 023, 024, 029 y 033.

No se recomienda ahora: RLS, un motor de políticas ni decoradores de alcance.
