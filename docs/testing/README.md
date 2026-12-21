# Pruebas

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

| Documento                            | Contenido                                     |
| ------------------------------------ | --------------------------------------------- |
| [strategy.md](strategy.md)           | Niveles, herramientas y ejecución             |
| [test-cases.md](test-cases.md)       | Casos existentes de plataforma y recomendados |
| [coverage-gaps.md](coverage-gaps.md) | Huecos                                        |

## Inventario (recuento estático)

| Nivel                                          | Archivos | Declaraciones `it`/`test` |
| ---------------------------------------------- | -------- | ------------------------- |
| Unitarias (`app/src/**/*.spec.ts`)             | 133      | 987                       |
| E2E (`app/test/*.e2e-spec.ts`)                 | 20       | 175                       |
| Integración (`app/test/*.integration-spec.ts`) | 16       | 150                       |

El recuento es una búsqueda de texto: `it.each` cuenta como uno. Los resultados de ejecución están abajo.

## Ejecución y cobertura medidas

Ejecutadas el 2026-12-21 sobre el commit documentado, con Node 24.18.0 (el proyecto declara Node 22) y en una copia temporal del repositorio.

| Comando                                   | Resultado                               |
| ----------------------------------------- | --------------------------------------- |
| `npm test`                                | 133 archivos, 1417 pruebas, todas pasan |
| `npm run test:e2e`                        | 20 archivos, 191 pruebas, todas pasan   |
| `npm run test:integration` (Docker)       | 16 archivos, 166 pruebas, todas pasan   |
| `npm run test:cov -- --testTimeout=60000` | 1608 pruebas, todas pasan               |

Con el límite por defecto de 5 s, `npm run test:cov` falló en 2 de 1608 pruebas por tiempo agotado: [`xlsx-reader.hardening.spec.ts`](../../app/src/modules/beneficiaries/import/xlsx-reader.hardening.spec.ts#L248) y [`pdf-content.spec.ts`](../../app/src/modules/evidences/rules/pdf-content.spec.ts#L115). Es fragilidad bajo instrumentación, no un fallo funcional.

Cobertura (unitarias y E2E; no incluye las de integración):

| Métrica    | Cubierto            |
| ---------- | ------------------- |
| Sentencias | 78.56 % (6510/8286) |
| Ramas      | 67.14 % (2982/4441) |
| Funciones  | 75.51 % (1687/2234) |
| Líneas     | 79.86 % (6110/7650) |

### Líneas cubiertas por área

| Área                        | Cobertura         |
| --------------------------- | ----------------- |
| `generate-openapi.ts`       | 0.0 % (0/8)       |
| `main.ts`                   | 0.0 % (0/15)      |
| `risk-policy.ts`            | 0.0 % (0/10)      |
| `modules/dashboard`         | 23.3 % (10/43)    |
| `modules/notifications`     | 50.8 % (101/199)  |
| `modules/alert-actions`     | 52.4 % (55/105)   |
| `modules/audit`             | 56.0 % (14/25)    |
| `common/interceptors`       | 61.2 % (41/67)    |
| `modules/promotions`        | 61.4 % (433/705)  |
| `modules/mail`              | 67.3 % (37/55)    |
| `modules/risk`              | 71.4 % (404/566)  |
| `modules/reports`           | 71.9 % (161/224)  |
| `modules/condonation-plans` | 75.2 % (294/391)  |
| `modules/programs`          | 75.9 % (107/141)  |
| `modules/academic-tracking` | 76.1 % (625/821)  |
| `modules/grading-models`    | 78.5 % (336/428)  |
| `modules/wellbeing`         | 83.8 % (165/197)  |
| `modules/ies`               | 85.3 % (99/116)   |
| `modules/beneficiaries`     | 85.8 % (767/894)  |
| `modules/academic-periods`  | 86.8 % (289/333)  |
| `modules/self-reports`      | 87.4 % (514/588)  |
| `app.setup.ts`              | 88.9 % (32/36)    |
| `modules/auth`              | 90.5 % (114/126)  |
| `modules/password-recovery` | 92.3 % (36/39)    |
| `database`                  | 93.9 % (92/98)    |
| `modules/storage`           | 94.7 % (36/38)    |
| `modules/evidences`         | 94.9 % (466/491)  |
| `config`                    | 95.7 % (66/69)    |
| `common/guards`             | 96.2 % (25/26)    |
| `modules/users`             | 98.4 % (183/186)  |
| `common/utils`              | 99.4 % (350/352)  |
| `app.module.ts`             | 100.0 % (2/2)     |
| `common/common.module.ts`   | 100.0 % (2/2)     |
| `common/decorators`         | 100.0 % (5/5)     |
| `common/enums`              | 100.0 % (208/208) |
| `common/ports`              | 100.0 % (16/16)   |
| `common/schemas`            | 100.0 % (16/16)   |
| `modules/health`            | 100.0 % (9/9)     |

### Archivos con menos del 50 % de líneas cubiertas (20 líneas o más)

Varios se ejercitan en las pruebas de integración, que esta medición no cuenta.

| Archivo                                                                                                                                                        | Cobertura        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| [`src/modules/promotions/dao/prisma-promotion.dao.ts`](../../app/src/modules/promotions/dao/prisma-promotion.dao.ts)                                           | 4.16 % (7/168)   |
| [`src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts`](../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts)                 | 5.07 % (7/138)   |
| [`src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts`](../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts)                                 | 8.6 % (8/93)     |
| [`src/modules/risk/dao/risk-sources.ts`](../../app/src/modules/risk/dao/risk-sources.ts)                                                                       | 8.82 % (3/34)    |
| [`src/modules/dashboard/dashboard.service.ts`](../../app/src/modules/dashboard/dashboard.service.ts)                                                           | 11.42 % (4/35)   |
| [`src/modules/risk/dao/prisma-risk.dao.ts`](../../app/src/modules/risk/dao/prisma-risk.dao.ts)                                                                 | 13.86 % (14/101) |
| [`src/modules/notifications/dao/prisma-alert-sweep.dao.ts`](../../app/src/modules/notifications/dao/prisma-alert-sweep.dao.ts)                                 | 13.95 % (6/43)   |
| [`src/modules/grading-models/dao/prisma-grading-model-assignment.dao.ts`](../../app/src/modules/grading-models/dao/prisma-grading-model-assignment.dao.ts)     | 14.28 % (5/35)   |
| [`src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts`](../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts)               | 14.28 % (8/56)   |
| [`src/modules/grading-models/dao/prisma-grading-model.dao.ts`](../../app/src/modules/grading-models/dao/prisma-grading-model.dao.ts)                           | 14.28 % (8/56)   |
| [`src/modules/self-reports/dao/prisma-self-report.dao.ts`](../../app/src/modules/self-reports/dao/prisma-self-report.dao.ts)                                   | 15.62 % (10/64)  |
| [`src/modules/reports/dao/prisma-report-data.dao.ts`](../../app/src/modules/reports/dao/prisma-report-data.dao.ts)                                             | 16 % (4/25)      |
| [`src/modules/academic-periods/dao/prisma-academic-period.dao.ts`](../../app/src/modules/academic-periods/dao/prisma-academic-period.dao.ts)                   | 16.66 % (6/36)   |
| [`src/modules/academic-tracking/dao/prisma-effective-grading-model.dao.ts`](../../app/src/modules/academic-tracking/dao/prisma-effective-grading-model.dao.ts) | 20 % (4/20)      |
| [`src/modules/notifications/alert-notice.service.ts`](../../app/src/modules/notifications/alert-notice.service.ts)                                             | 22.22 % (6/27)   |
| [`src/common/interceptors/audit.interceptor.ts`](../../app/src/common/interceptors/audit.interceptor.ts)                                                       | 23.52 % (8/34)   |
| [`src/modules/notifications/dao/prisma-notice.dao.ts`](../../app/src/modules/notifications/dao/prisma-notice.dao.ts)                                           | 23.8 % (5/21)    |
| [`src/modules/beneficiaries/dao/prisma-student-account.dao.ts`](../../app/src/modules/beneficiaries/dao/prisma-student-account.dao.ts)                         | 24.24 % (8/33)   |
| [`src/modules/risk/dao/prisma-risk-overview.dao.ts`](../../app/src/modules/risk/dao/prisma-risk-overview.dao.ts)                                               | 24.24 % (8/33)   |
| [`src/modules/programs/dao/prisma-program.dao.ts`](../../app/src/modules/programs/dao/prisma-program.dao.ts)                                                   | 25 % (6/24)      |
| [`src/modules/alert-actions/dao/prisma-alert-action.dao.ts`](../../app/src/modules/alert-actions/dao/prisma-alert-action.dao.ts)                               | 25 % (8/32)      |
| [`src/modules/programs/dao/prisma-program-beneficiary.dao.ts`](../../app/src/modules/programs/dao/prisma-program-beneficiary.dao.ts)                           | 27.27 % (6/22)   |
| [`src/modules/reports/dao/prisma-report-export.dao.ts`](../../app/src/modules/reports/dao/prisma-report-export.dao.ts)                                         | 28.12 % (9/32)   |
| [`src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts`](../../app/src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts)                         | 31.11 % (14/45)  |
