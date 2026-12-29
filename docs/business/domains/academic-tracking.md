# Seguimiento académico

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Ficha por becario y periodo con cortes, asistencia, inglés y observaciones.

## Qué incluye

- Generación de fichas al abrir el periodo.
- Carga de cortes con cálculo de nota y estado académico, historial y correcciones con motivo.
- Flujo de cierre: solicitud del operador, aprobación o devolución del administrador.

## Límites conocidos

- **Un periodo reabierto no recibe fichas nuevas.** Se reabre para corregir lo que ya tenía; una ficha de alguien que entró después impediría volver a cerrarlo. Si hace falta, se crea con `POST /api/v1/tracking-records`.
- Sin registro por asignaturas (modelo M5).
- El diseño pide exportar notas desde la ficha; la exportación existente es el reporte `GRADES` del dominio de monitoreo.

### Cómo se crean las fichas de un periodo

1. Al abrirlo, la API crea las fichas de cada IES en lotes de 200 estudiantes, y cada lote se guarda por separado.
2. Cada 5 minutos, la tarea `tracking-generation` del worker busca estudiantes activos sin ficha en los periodos abiertos y crea las que falten. Cubre una caída a mitad, una IES que falló y un modelo de calificación asignado tarde.
3. Mientras se guarda un lote, el periodo no se puede cerrar.

Repetir el proceso no duplica fichas. Si a un estudiante no le corresponde ningún modelo, se queda sin ficha y el log dice `… active students of IES … have no sheet in period …`; al asignar el modelo, la siguiente revisión la crea.

Probado el 28/12/2026 con 4000 estudiantes en una IES, PostgreSQL 16 en un contenedor local y una caída simulada tras el primer lote: la siguiente revisión creó las que faltaban, sin duplicados. Antes, con 4000 no se creaba ninguna.

## Documentación detallada

- [Reglas de negocio](../business-rules.md)

[Volver a la visión general](../overview.md)
