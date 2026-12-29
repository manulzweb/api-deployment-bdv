# fix/unify-pending-fixes

- Une en una sola rama los cambios que solo estaban en local: cada uno tiene su nota en esta carpeta.
- La prueba del pool de autenticación pasa a `app/test/integration/infrastructure/`.
- Se añade la auditoría de requisitos y SOLID del 23-12-2026. Es una foto de `6d6d507`: parte de sus hallazgos ya está corregida.
- Solo corre un migrador a la vez (bloqueo de aviso): el vigilante de la imagen anterior ya no devuelve a las vistas una IES que se está migrando.
- Un reporte bloquea la reconstrucción de las vistas mientras lee, así que no omite una IES sin avisarlo.
- El panel no guarda en caché cifras si cambió, mientras las contaba, qué IES faltaban.
- Repetir una promoción masiva con las mismas decisiones omite a quien ya se promovió, también si se graduó. Pedir un solo estudiante ya promovido, o una decisión distinta de la guardada, sigue siendo `409`.
- Promover responde `409` si el programa del estudiante cambió después de evaluarlo.
