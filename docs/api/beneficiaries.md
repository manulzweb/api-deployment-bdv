# API de beneficiarios

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

Todas requieren Bearer con sesión; `POST` y `PATCH` requieren además CSRF. No existe `DELETE` de beneficiarios (**No implementado**). Las rutas `/beneficiaries/{beneficiaryId}/...` de seguimiento, riesgo, bienestar y evidencias pertenecen a otros dominios.

| Método | Ruta                                    | Permiso                               | Códigos                           | Detalle                                                                                    |
| ------ | --------------------------------------- | ------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------ |
| POST   | `/api/v1/beneficiaries`                 | `students:manage`                     | 201, 400, 401, 403, 404, 409, 429 | [contrato](../features/beneficiaries/registration.md#post-apiv1beneficiaries)              |
| GET    | `/api/v1/beneficiaries`                 | `students:view`                       | 200, 400, 401, 403, 429           | [contrato](../features/beneficiaries/search-and-detail.md#get-apiv1beneficiaries)          |
| GET    | `/api/v1/beneficiaries/{id}`            | `students:view`                       | 200, 400, 401, 403, 404, 429      | [contrato](../features/beneficiaries/search-and-detail.md#get-apiv1beneficiariesid)        |
| PATCH  | `/api/v1/beneficiaries/{id}`            | `students:manage`                     | 200, 400, 401, 403, 404, 409, 429 | [contrato](../features/beneficiaries/update.md#patch-apiv1beneficiariesid)                 |
| PATCH  | `/api/v1/beneficiaries/{id}/status`     | `students:manage` o `benefit:reverse` | 200, 400, 401, 403, 404, 409, 429 | [contrato](../features/beneficiaries/status-lifecycle.md#patch-apiv1beneficiariesidstatus) |
| POST   | `/api/v1/beneficiaries/import/validate` | `students:manage`                     | 200, 400, 401, 403, 413, 429      | [contrato](../features/beneficiaries/bulk-import.md#post-apiv1beneficiariesimportvalidate) |
| POST   | `/api/v1/beneficiaries/import`          | `students:manage`                     | 200, 400, 401, 403, 413, 429      | [contrato](../features/beneficiaries/bulk-import.md#post-apiv1beneficiariesimport)         |
