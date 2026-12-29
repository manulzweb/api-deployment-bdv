# Datos de una universidad no disponibles (`503`)

Cuando la actualización de una universidad que ya funcionaba está pendiente o falló, la API no entrega cifras parciales: responde `503`.

```json
{
  "statusCode": 503,
  "error": "Service Unavailable",
  "errorCode": "IES_DATA_UNAVAILABLE",
  "message": "The data of these IES is temporarily unavailable: demo-uac. Try again later.",
  "iesIds": ["demo-uac"]
}
```

## Qué debe hacer el frontend

1. Distinguirlo por `errorCode`, no por el texto.
2. Mostrar: «Información temporalmente no disponible. Una institución está en actualización; intenta más tarde.» No mostrar ceros ni datos anteriores como si fueran actuales.
3. Si el usuario es global (`ADMIN`, `SUPERVISOR`), ofrecer filtrar por una universidad que no esté en `iesIds`.
4. No cerrar la sesión ni bloquear el resto de la aplicación. Puede haber un botón para reintentar.

## Cuándo aparece

| Consulta                                          | Con la universidad C no disponible |
| ------------------------------------------------- | ---------------------------------- |
| Total o listado sin filtrar                       | `503`                              |
| Con `iesId` de A, o un operador o estudiante de A | Funciona                           |
| Con `iesId` de C, o un operador o estudiante de C | `503`                              |
| Un registro por su id que se encuentra            | Funciona                           |
| Un registro por su id que no se encuentra         | `503`: podría ser de C             |
| Escrituras sobre datos de C                       | `503`                              |
| Solicitar un reporte que incluya a C              | `503`                              |
| Un reporte ya solicitado que incluye a C          | Queda pendiente hasta que C vuelva |

Una universidad **nueva** que todavía se aprovisiona no produce este error.

Cerrar un periodo, cambiar su calendario o la política de riesgo sigue respondiendo `409` mientras falten datos.

La cabecera `X-Incomplete-Ies` ya no existe.
