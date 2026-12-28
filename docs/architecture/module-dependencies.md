# Dependencias entre módulos

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Generado con un script que recorre los `import` de 540 archivos `.ts` de `app/src` (sin `*.spec.ts` ni `generated/`) y el arreglo `imports` de cada `*.module.ts`. El análisis y la lectura del resultado están en [dependencies.md](dependencies.md).

Se omiten las piezas transversales (`common`, `database`, `config`, `auth`, `generated`), que aparecen en la tabla final.

## Tabla

| Módulo              | Depende de                                                                             | Usado por                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `academic-periods`  | ies                                                                                    | academic-tracking, condonation-plans, evidences, grading-models, notifications, promotions, self-reports |
| `academic-tracking` | academic-periods, grading-models, risk                                                 | promotions, wellbeing                                                                                    |
| `audit`             | —                                                                                      | password-recovery                                                                                        |
| `beneficiaries`     | ies, programs, users                                                                   | evidences, promotions, self-reports                                                                      |
| `condonation-plans` | academic-periods                                                                       | —                                                                                                        |
| `evidences`         | academic-periods, beneficiaries, ies, storage                                          | —                                                                                                        |
| `grading-models`    | academic-periods, ies, programs, risk                                                  | academic-tracking, ies, promotions                                                                       |
| `ies`               | grading-models, storage                                                                | academic-periods, beneficiaries, evidences, grading-models, users                                        |
| `mail`              | —                                                                                      | notifications, password-recovery, reports, users                                                         |
| `notifications`     | academic-periods, mail, risk, self-reports                                             | —                                                                                                        |
| `password-recovery` | audit, mail                                                                            | —                                                                                                        |
| `programs`          | —                                                                                      | beneficiaries, grading-models                                                                            |
| `promotions`        | academic-periods, academic-tracking, beneficiaries, grading-models, risk, self-reports | —                                                                                                        |
| `reports`           | mail                                                                                   | —                                                                                                        |
| `risk`              | —                                                                                      | academic-tracking, grading-models, notifications, promotions, self-reports                               |
| `self-reports`      | academic-periods, beneficiaries, risk                                                  | notifications, promotions                                                                                |
| `storage`           | —                                                                                      | evidences, ies                                                                                           |
| `users`             | ies, mail                                                                              | beneficiaries                                                                                            |
| `wellbeing`         | academic-tracking                                                                      | —                                                                                                        |

## Dependencias transversales

| Módulo              | common | database | auth | config | generated |
| ------------------- | ------ | -------- | ---- | ------ | --------- |
| `academic-periods`  | sí     | sí       | sí   | —      | sí        |
| `academic-tracking` | sí     | sí       | sí   | —      | sí        |
| `alert-actions`     | sí     | sí       | sí   | —      | sí        |
| `audit`             | sí     | sí       | —    | —      | sí        |
| `auth`              | sí     | sí       | —    | sí     | —         |
| `beneficiaries`     | sí     | sí       | sí   | —      | sí        |
| `condonation-plans` | sí     | sí       | sí   | —      | sí        |
| `dashboard`         | sí     | sí       | sí   | —      | sí        |
| `evidences`         | sí     | sí       | —    | sí     | sí        |
| `grading-models`    | sí     | sí       | sí   | —      | sí        |
| `health`            | sí     | —        | —    | —      | —         |
| `ies`               | sí     | sí       | sí   | —      | sí        |
| `mail`              | —      | —        | —    | sí     | —         |
| `notifications`     | sí     | sí       | —    | —      | sí        |
| `password-recovery` | sí     | —        | sí   | sí     | sí        |
| `programs`          | sí     | sí       | sí   | —      | sí        |
| `promotions`        | sí     | sí       | sí   | —      | sí        |
| `reports`           | sí     | sí       | —    | sí     | sí        |
| `risk`              | sí     | sí       | sí   | —      | sí        |
| `self-reports`      | sí     | sí       | sí   | —      | sí        |
| `storage`           | sí     | —        | —    | sí     | —         |
| `users`             | sí     | —        | sí   | sí     | —         |
| `wellbeing`         | sí     | sí       | —    | —      | sí        |
