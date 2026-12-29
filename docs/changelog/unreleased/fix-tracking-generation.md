# fix/tracking-generation

- Abrir un periodo crea las fichas en lotes de 200 en lugar de una sola transacción por IES: con 4000 estudiantes ya no se pierden todas (ARCH-003, F-TRK-020).
- El worker crea cada 5 minutos las fichas que falten en los periodos abiertos: tras una caída, un fallo de una IES o un modelo asignado tarde (F-TRK-006). Los periodos reabiertos no reciben fichas nuevas.
- El log avisa de cuántos estudiantes activos quedan sin ficha por no tener modelo de calificación.
