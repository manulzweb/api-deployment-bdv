# feature/56-risk-engine

- El seguimiento calcula el riesgo académico, de bienestar, proyecto de vida y condonación junto con el nivel general, la tendencia y el historial de reglas aplicadas.
- Las políticas globales y por IES se administran con `npm run risk:policy`. Cada cambio registra el motivo y programa el recálculo de los periodos abiertos.
- Las migraciones pública y por IES habilitan el recálculo automático y la recuperación de trabajos interrumpidos.
- El tablero cuenta el último resultado de cada beneficiario. El motor actualiza las alertas de riesgo general y conserva las abiertas cuando faltan datos.
- La API incorpora cinco operaciones para consultar niveles e historial, recalcular por estudiante y leer o configurar las políticas globales y por IES. La bitácora conserva el usuario y el motivo de cada acción manual.
