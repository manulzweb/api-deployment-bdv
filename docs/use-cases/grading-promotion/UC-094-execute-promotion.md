# UC-094 — Ejecutar promoción individual o masiva

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

- **ID:** UC-094
- **Nombre:** Ejecutar promoción individual o masiva
- **Actores:** Administrador, Operador IES
- **Permisos:** promotion:run
- **Precondiciones:** Periodo cerrado y candidatos evaluados.

## Escenarios

### Masiva

- **Given** candidatos elegibles
- **When** se ejecuta
- **Then** avanzan de semestre o se gradúan

### Por decidir

- **Given** un REQUIRES_DECISION sin decisión
- **When** ejecuta en bloque
- **Then** recibe 409 y se revierte esa IES

### Sin evaluar

- **Given** un candidato sin evaluación
- **When** ejecuta
- **Then** recibe 409

### Repetida

- **Given** un beneficiario ya promovido enviado solo
- **When** ejecuta
- **Then** recibe 409

## Endpoints

- `POST /api/v1/promotions/execute`

Funcionalidad: [promotion-execution](../../features/grading-promotion/promotion-execution.md)
