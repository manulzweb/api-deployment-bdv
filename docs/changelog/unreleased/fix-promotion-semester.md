# fix/promotion-semester

- Ejecutar promociones responde `409` y no escribe nada si el semestre de algún estudiante cambió después de evaluarlo: por una corrección, por otro periodo o por una promoción tardía (ARCH-004). Se resuelve volviendo a evaluar el periodo.
- **El frontend debe mostrar ese `409` y ofrecer evaluar de nuevo.** El mensaje dice qué estudiante lo causa.
