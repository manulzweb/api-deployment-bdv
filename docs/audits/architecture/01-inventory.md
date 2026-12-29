# 1. Inventario

## Identificación

| Dato                    | Valor                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rama y commit           | `refactor/split-large-daos`, `fee18c4`                                                                                                                                          |
| Archivos versionados    | 1245: 788 en `app/src`, 80 en `app/test`, 63 en `app/prisma`, 179 en `docs`, 66 en `specs`                                                                                      |
| Puntos de entrada       | `main.ts` (API), `worker.ts`, `create-admin.ts`, `risk-policy.ts`, `generate-openapi.ts`, `scripts/migrate-tenants.ts`, `scripts/watch-tenants.ts`, `scripts/grant-app-role.ts` |
| Procesos en producción  | API, worker, vigilante de universidades y dos Redis (caché y seguridad); PostgreSQL es externo                                                                                  |
| Tecnologías instaladas  | NestJS 12.6.3, TypeScript 6.0.3, Prisma 7.10.1, better-auth 1.7.30, BullMQ 6.9.1, Zod 4.6.7, Vitest 4.1.12, imagen Node 22                                                      |
| Base de datos           | 28 modelos públicos y 26 por universidad; 23 y 18 migraciones; 19 vistas comunes                                                                                                |
| Calidad                 | ESLint, oxlint, Prettier, Knip, cspell, commitlint, Spectral, nestjs-doctor, SonarQube; 6 workflows, hoy desactivados                                                           |
| Requisitos y decisiones | `specs/`, `docs/architecture/adr` (4 ADR), `docs/business`                                                                                                                      |

## Métricas

| Métrica                              | Valor                                                                                     | Origen              |
| ------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------- |
| Código de producción                 | 642 archivos, 48.528 líneas                                                               | Medido              |
| Módulos                              | 24 carpetas; 35 archivos `*.module.ts`                                                    | Medido              |
| Controladores / servicios / DAO      | 34 / 82 / 87 archivos (los DAO incluyen contratos)                                        | Medido por nombre   |
| Puertos                              | 17 archivos en `common/ports`; 66 archivos con clases abstractas en total                 | Medido              |
| Ciclos de importación entre módulos  | 0                                                                                         | Medido              |
| Importaciones internas entre módulos | 83; unas 18 llegan a detalles internos                                                    | Medido / juicio     |
| Complejidad ciclomática media        | 2,03 en 2573 funciones; 25 pasan de 10 y 2 de 15                                          | Medido              |
| Funciones largas                     | 156 de más de 30 líneas; 26 de más de 60                                                  | Medido              |
| Archivo mayor                        | `tracking-validation.rules.ts`, 626 líneas                                                | Medido              |
| Duplicación                          | 0,81 % (ventanas de 12 líneas, aproximado)                                                | Medido              |
| Cobertura unitaria y e2e             | 79,1 % líneas, 67,6 % ramas; los DAO de Prisma, 20,8 % porque la integración no se cuenta | Medido              |
| Pruebas                              | 1587/1590 unitarias (3 fallos conocidos en Windows), 227/227 e2e, 181/181 integración     | Ejecutado           |
| Dependencias y código sin usar       | Knip no informa ninguno; hay 2 archivos solo de pruebas en `src`                          | Ejecutado / lectura |
| Complejidad cognitiva                | **No disponible**: ninguna herramienta instalada la calcula                               | -                   |

## Módulos por tamaño y dependencias

| Módulo              | Líneas | Usa | Lo usan |
| ------------------- | ------ | --- | ------- |
| `academic-tracking` | 5408   | 5   | 2       |
| `promotions`        | 5096   | 7   | 0       |
| `beneficiaries`     | 5015   | 4   | 4       |
| `self-reports`      | 3849   | 4   | 2       |
| `condonation-plans` | 3237   | 2   | 0       |
| `grading-models`    | 2859   | 5   | 2       |
| `risk`              | 2809   | 1   | 5       |
| `evidences`         | 2117   | 4   | 0       |
| `academic-periods`  | 2070   | 2   | 7       |
| `reports`           | 1605   | 2   | 0       |
| `wellbeing`         | 1479   | 1   | 0       |
| `auth`              | 1312   | 0   | 15      |
| `users`             | 1130   | 3   | 1       |
| `programs`          | 1002   | 1   | 2       |
| `notifications`     | 798    | 4   | 0       |
| `ies`               | 713    | 2   | 5       |
| `alert-actions`     | 679    | 1   | 0       |
| `mail`              | 452    | 0   | 4       |
| `dashboard`         | 421    | 1   | 0       |
| `sessions`          | 367    | 1   | 0       |
| `password-recovery` | 289    | 3   | 0       |
| `audit`             | 278    | 0   | 1       |
| `storage`           | 271    | 0   | 3       |
| `health`            | 145    | 0   | 0       |

## Registro de lectura

| Área                                                                                         | Estado                                                                                  | Quién           |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------- |
| `academic-tracking`, `promotions`, `grading-models`                                          | Leídos completos                                                                        | Dominio         |
| `beneficiaries`                                                                              | Leído completo, salvo unas 18 líneas del lector XML                                     | Pruebas         |
| `condonation-plans`, `src/database`, todos los DAO, migraciones                              | Leídos completos; la migración inicial por universidad, solo índices, reglas y triggers | Persistencia    |
| `risk`, `reports`, `notifications`, `dashboard`, `mail`, `alert-actions`, `worker`, `deploy` | Leídos, con la cola de un archivo de valores por defecto cortada                        | Infraestructura |
| `auth`, `users`, `sessions`, `password-recovery`, `audit`, `evidences`, `storage`            | Leídos completos salvo DTO y módulos                                                    | Seguridad       |
| `academic-periods`, `ies`, `programs`, `health`, `common`, `config`                          | Leídos completos                                                                        | Arquitectura    |
| `self-reports`, `wellbeing`, especificaciones y documentación principal                      | Leídos completos                                                                        | Documentación   |
| 34 controladores                                                                             | 6 línea a línea; 28 mediante un extractor de decoradores y llamadas                     | Seguridad       |

**Pendiente o parcial:** cuerpos de la mayoría de pruebas e2e y de integración, semillas, diagramas existentes, diseño funcional, 37 archivos de la auditoría de seguridad del 22-12-2026 y contenido de `openapi.json`.

**Excluido:** `src/generated` (código generado), `dist`, `node_modules`, cobertura, `storage` y `report-files` (datos operativos).
