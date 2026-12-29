# Tablero de seguimiento institucional

En `GET /api/v1/dashboard/analytics` el operador consulta exclusivamente su IES. Al solicitar una IES ajena recibe 404. Los filtros de sexo, convocatoria y programa delimitan la población. El periodo restringe las mediciones, los seguimientos y los planes.

Para cada IES, `riskByLevel` distribuye a los beneficiarios según su última medición global en el periodo indicado o en el más reciente con medición. Los beneficiarios sin medición cuentan en `NO_DATA`. La suma de los niveles debe coincidir con `beneficiaries` y el valor de `HIGH` con `highRisk`.

La respuesta también incluye `byProgram` con el mismo desglose por programa de la IES (`programId`, `name`, `beneficiaries`, `riskByLevel`, `highRisk` y `pendingTracking`), bajo los mismos filtros y el mismo periodo. El operador usa este desglose en su tablero porque su alcance es una sola IES.

La prueba de integración de reportes contrasta el total global con la suma de instituciones y comprueba el aislamiento con datos de PostgreSQL.
