# Seguimiento académico

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Ficha por becario y periodo con cortes, asistencia, inglés y observaciones.

## Qué incluye

- Generación de fichas al abrir el periodo.
- Carga de cortes con cálculo de nota y estado académico, historial y correcciones con motivo.
- Flujo de cierre: solicitud del operador, aprobación o devolución del administrador.

## Límites conocidos

- **Unos 3000 estudiantes nuevos por IES al abrir un periodo.** Las fichas de cada IES se crean en una sola transacción, que se cancela a los 5 segundos. Si se cancela, esa IES se queda sin ninguna ficha aunque el periodo quede abierto. Está pendiente de corregir (F-TRK-020 en la [deuda técnica](../../audits/technical-debt/technical-debt.md)).
- Sin registro por asignaturas (modelo M5).
- El diseño pide exportar notas desde la ficha; la exportación existente es el reporte `GRADES` del dominio de monitoreo.

### Fichas al abrir un periodo: qué se midió

Medido el 28/12/2026 sobre el commit `fb61b34`, con PostgreSQL 16 en un contenedor local y una sola IES:

| Estudiantes nuevos | Tiempo | Fichas creadas |
| ------------------ | ------ | -------------- |
| 500                | 0,7 s  | 500            |
| 1000               | 1,3 s  | 1000           |
| 2000               | 2,8 s  | 2000           |
| 3000               | 4,4 s  | 3000           |
| 4000               | 5,0 s  | 0 (cancelada)  |

- El límite es por IES, no por el total del programa. Con la base en otro servidor será menor, porque cada ficha hace una consulta más por la red.
- **Cómo detectarlo:** la API registra `Failed to generate tracking records for IES …` con el código `P2028`, y la IES no tiene fichas del periodo.
- **Qué hacer mientras tanto:** no hay forma de repetir la generación. Las fichas que falten se crean una por una con `POST /api/v1/tracking-records`.

## Documentación detallada

- [Reglas de negocio](../business-rules.md)

[Volver a la visión general](../overview.md)
