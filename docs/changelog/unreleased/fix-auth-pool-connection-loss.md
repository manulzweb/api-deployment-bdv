# fix/auth-pool-connection-loss

- La API ya no se cae cuando PostgreSQL corta las conexiones de autenticación, por ejemplo al reiniciarse. Antes el proceso terminaba, tanto si la conexión estaba libre como en uso. Ahora se registra el corte, falla solo la consulta afectada y la siguiente abre otra conexión.
- Ese pool se cierra al apagar la aplicación.
- Prueba: `test/auth-pool.integration-spec.ts` corta conexiones reales en PostgreSQL.
