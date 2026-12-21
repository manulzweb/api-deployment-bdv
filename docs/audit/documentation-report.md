# Informe final de la documentación

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.
> Documento generado a partir de la revisión del código.

Fecha: 2026-12-21.

## Cifras

| Medida                                  | Valor                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Archivos versionados                    | 941                                                                                                    |
| Archivos analizados (elegibles)         | 931 de 931 elegibles (100 %, declarado por los agentes); 98.9 % del total                              |
| Líneas analizadas en archivos elegibles | 94453                                                                                                  |
| Funcionalidades                         | 63 (Implementado: 57, Parcialmente implementado: 6)                                                    |
| Endpoints de controladores documentados | 132 de 132 (131 de dominio y `/health`), más las rutas nativas `/api/auth/*`                           |
| Casos de uso                            | 135                                                                                                    |
| Reglas de negocio                       | 310 de dominio, más las transversales BR-PRG                                                           |
| Diagramas                               | 256 Mermaid y 8 PlantUML                                                                               |
| Controles de seguridad en la matriz     | 43 (Implementado: 26, Parcialmente implementado: 11, No implementado: 4, Pendiente de verificación: 2) |
| Hallazgos de seguridad                  | 59 (alta: 6, media: 23, baja: 21, info: 9)                                                             |
| Hallazgos técnicos                      | 139 (alta: 7, media: 45, baja: 71, info: 16)                                                           |
| Contradicciones en documentación previa | 46 (media: 8, baja: 26, info: 12)                                                                      |
| Brechas de cobertura de pruebas         | 116                                                                                                    |
| Archivos de documentación creados       | 286 bajo `docs/`; `README.md` reescrito                                                                |

Los hallazgos pueden solaparse: varios agentes llegaron al mismo problema desde dominios distintos (por ejemplo, F-PLT-003 duplica F-IAM-004, así que los de seguridad de severidad alta son 5 problemas distintos).

## Líneas por categoría

| Categoría                                        | Archivos | Líneas |
| ------------------------------------------------ | -------- | ------ |
| Código de la aplicación (`app/src/**/*.ts`)      | 540      | 43012  |
| Pruebas E2E, integración y dobles (`app/test/`)  | 63       | 19275  |
| Pruebas unitarias (`app/src/**/*.spec.ts`)       | 133      | 19019  |
| Documentación y especificaciones previas         | 109      | 6403   |
| Esquemas, migraciones y semillas (`app/prisma*`) | 44       | 5077   |
| Configuración, CI, scripts y otros               | 42       | 1667   |

Excluidos: `app/package-lock.json` (generado), `docs/openapi.json` (generado; contrastado por rutas y códigos), PDF, imágenes y ficheros binarios de prueba.

## Verificaciones hechas

| Verificación                               | Resultado                                                                                                                                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pruebas unitarias, E2E e integración       | 1417, 191 y 166; todas pasan (copia temporal)                                                                                                                                                                       |
| Cobertura                                  | líneas 79,86 %                                                                                                                                                                                                      |
| Rutas frente a `openapi.json`              | 132 de 132, sin diferencias                                                                                                                                                                                         |
| Hallazgos de seguridad y de severidad alta | Revisión cruzada de 68 por un segundo agente: 51 confirmados, 15 potenciales, 2 afirmaciones refutadas y corregidas                                                                                                 |
| Sintaxis Mermaid                           | Analizada con `mermaid` 11, sin errores                                                                                                                                                                             |
| Formato                                    | `prettier --check` sin avisos                                                                                                                                                                                       |
| Enlaces relativos                          | Comprobados por script                                                                                                                                                                                              |
| Revisión final independiente               | Permisos y roles de las 132 rutas; unos 27 contratos a mano; flujos del README, hallazgos altos y búsqueda de secretos. Encontró 7 errores, ya corregidos. No contrastó cuerpos ni respuestas de unos 105 endpoints |
| Código fuente                              | Sin cambios: fuera de `docs/` solo cambia `README.md`                                                                                                                                                               |

## Limitaciones

- La lectura completa de cada archivo la declara cada agente; no se verificó mecánicamente. La revisión cruzada de seguridad no releyó las líneas de importación ni toda la importación XLSX y varios DAO con SQL.
- Los contratos de cada endpoint se contrastaron con el código; no se llamó a una API levantada, salvo las pruebas existentes.
- No se inspeccionó un despliegue ni un PostgreSQL de producción: TLS, proxy, cifrado en reposo, protecciones de rama y concurrencia real quedan pendientes de verificación.
- Los hallazgos marcados como potenciales no se reprodujeron.
- Los PlantUML no se compilaron (no hay Java); solo se comprobó su balance.
- No se ejecutó un escáner de vulnerabilidades de dependencias ni se analizó el historial de Git commit por commit.
- La estructura `docs/architecture`, `docs/features`, etc. sigue lo pedido; `ai/AGENTS.md` describe otra organización de `docs/` y habrá que acordar cuál queda.
