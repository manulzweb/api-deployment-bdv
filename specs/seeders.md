# Generador de demostración 2023–2026

El [recorrido de presentación](../docs/guides/demo-2026.md) contiene los accesos de prueba y el detalle de cada caso. Los dos escenarios comparten el calendario, la configuración de autorreportes, las reglas de promoción y los usuarios de la Secretaría.

## Ejecución local

Desde la raíz de `bdv-backend`, configura `NODE_ENV=development`, `POSTGRES_DB=bdv` y una contraseña local `SEED_PASSWORD` de ocho o más caracteres en `.env`. Evita usar credenciales de otros entornos. Los comandos de carga son explícitos. Reiniciar el contenedor aplica migraciones y conserva la información existente.

```sh
docker compose up -d --build
# Espera a que la API esté lista y termine de compilar dist.
curl --fail http://localhost:3000/health
docker compose exec api npm run seed:all
docker compose exec api npm run seed:validate
```

| Comando dentro de api           | Alcance                                                                                                                                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run seed:demo`             | Uninorte con Valentina y Simón Bolívar sin estudiantes. Prepara los reportes.                                                                                                             |
| `npm run seed:historical`       | 250 estudiantes, cuatro universidades históricas y sus expedientes.                                                                                                                       |
| `npm run seed:all`              | Ambos escenarios, verificación y reportes.                                                                                                                                                |
| `npm run seed:validate`         | Comprueba expedientes y archivos sin modificar datos. Los totales excluyen altas manuales.                                                                                                |
| `npm run seed:reports`          | Genera los Excel que faltan para los dos perfiles globales. Conserva cada exportación disponible durante su vigencia.                                                                     |
| `npm run seed:reset-historical` | Sustituye los expedientes de los 250 identificadores históricos, incluidos cambios manuales sobre esos expedientes. Conserva a Valentina y a los estudiantes con identificadores propios. |

## Secuencia y límites

1. [El punto de entrada](../app/prisma/seeds/index.mjs) comprueba el entorno y usa un bloqueo de sesión para evitar dos cargas simultáneas. En desarrollo trabaja en el contenedor de la API con la base local `db/bdv`. Las pruebas usan PostgreSQL aislado en localhost y rutas de almacenamiento independientes.
2. [El catálogo](../app/prisma/seeds/catalog.mjs) distribuye los ingresos en ocho cohortes semestrales mediante una permutación fija. Las seis instituciones utilizan tres cortes de 30 %, 30 % y 40 %. Se publica la versión del modelo después de guardar sus componentes. El banco de 26 preguntas usa puntajes de demostración.
3. Se crean y migran los esquemas de las IES antes de cargar fichas. Las operaciones de montaje inicial, expedientes y exportaciones son fases separadas. Se puede repetir el comando tras corregir un fallo. Los archivos ya escritos se verifican antes de reutilizarlos.
4. [La carga de expedientes](../app/prisma/seeds/populate.mjs) se realiza en una transacción. El calendario anterior queda temporalmente en preparación dentro de ella. Se registran los cortes antes de solicitar o aprobar el cierre. Los cálculos usan las funciones de calificación, tendencias, promoción y riesgo del backend. Las promociones se asientan después del cierre por institución. Los egresados entran a la beca con semestres avanzados.
5. La regeneración histórica usa los identificadores exactos del catálogo. Devuelve las fichas cerradas a corrección antes de rehacerlas. No desactiva restricciones, no elimina cuentas ni borra la bitácora. Los registros de auditoría de la simulación tienen identificadores deterministas. Los archivos físicos anteriores con contenido diferente se conservan.
6. La validación compara el tamaño y la huella de cada archivo con PostgreSQL, revisa los cortes obligatorios, las dimensiones de riesgo, las horas de los planes y las actas. El generador de Excel usa el servicio de reportes y abre cada libro para verificar su contenido. Las evidencias y las exportaciones dependen de los volúmenes privados de Docker.

Los datos corresponden al 22 de diciembre de 2026. La carga no congela el reloj del sistema. Los datos simulan situaciones académicas y no constituyen resultados reales de las instituciones.
