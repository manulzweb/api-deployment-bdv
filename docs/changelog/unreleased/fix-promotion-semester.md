# fix/promotion-semester

- Ejecutar promociones responde `409` si el semestre de algún estudiante cambió después de evaluarlo: por una corrección, por otro periodo o por una promoción tardía (ARCH-004). Se resuelve volviendo a evaluar el periodo. Si el cambio ocurre antes de ejecutar, no se escribe nada; si ocurre durante la ejecución, quedan promovidos los grupos de 25 ya guardados y al repetirla se sigue con el resto.
- **El frontend debe mostrar ese `409` y ofrecer evaluar de nuevo.** El mensaje dice qué estudiante lo causa.
