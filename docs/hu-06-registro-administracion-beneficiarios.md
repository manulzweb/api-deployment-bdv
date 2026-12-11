# HU-006 — Beneficiary Registration and Management

## 1. General Information

| Property             | Value                                            |
| -------------------- | ------------------------------------------------ |
| Project              | Beca de tu Vida                                  |
| User Story           | BDV-006                                          |
| Product Backlog Item | 2043                                             |
| Backend Developer    | Valery Avila                                     |
| Branch               | feat/hu-06-registro-administracion-beneficiarios |
| Status               | In Progress                                      |
| Last Update          | December 11, 2026                                |

## 2. Objective

Develop the backend functionalities required for beneficiary registration and management, following a modular architecture, runtime validation, automated testing, and API contracts documented through Swagger/OpenAPI.

## 3. Technology Stack

- NestJS
- TypeScript
- Zod
- Swagger / OpenAPI
- Vitest
- Supertest
- Docker
- Oxlint
- Prettier
- Husky

## 4. Module Architecture

| Component  | Responsibility                                          |
| ---------- | ------------------------------------------------------- |
| Controller | HTTP request handling and API documentation.            |
| Service    | Business logic and operation processing.                |
| Schemas    | Runtime validation and data contracts.                  |
| DTOs       | TypeScript types inferred from Zod schemas.             |
| Tests      | Automated verification of validation and HTTP behavior. |

## 5. Implemented API Contracts

| Method | Endpoint                         | Description                                     |
| ------ | -------------------------------- | ----------------------------------------------- |
| POST   | /api/v1/beneficiaries            | Individual beneficiary registration.            |
| GET    | /api/v1/beneficiaries            | Beneficiary listing, filtering, and pagination. |
| GET    | /api/v1/beneficiaries/:id        | Individual beneficiary retrieval.               |
| PATCH  | /api/v1/beneficiaries/:id        | Partial beneficiary update.                     |
| PATCH  | /api/v1/beneficiaries/:id/status | Beneficiary status update.                      |

All endpoints implement request validation. Actual database operations remain pending.

### 5.1. Individual Registration

Required request fields:

| Field           | Type    | Validation                      |
| --------------- | ------- | ------------------------------- |
| fullName        | string  | 1–150 characters                |
| documentNumber  | string  | 1–30 characters                 |
| email           | string  | Valid email address             |
| phone           | string  | 7–15 digits, optional leading + |
| originSchool    | string  | 1–200 characters                |
| iesId           | string  | Non-empty identifier            |
| programId       | string  | Non-empty identifier            |
| currentSemester | integer | Minimum 1                       |
| admissionDate   | string  | ISO date                        |
| cohortYear      | integer | 1900–9999                       |

Unknown properties are rejected.

### 5.2. Beneficiary Update

The update endpoint provisionally accepts the following optional fields:

- fullName
- email
- phone
- originSchool
- admissionDate

At least one editable field must be provided.

Restricted and unknown properties are rejected. Additional academic field updates require business rule confirmation.

### 5.3. Individual Retrieval

Beneficiary identifiers are validated as non-empty strings without surrounding whitespace.

The definitive identifier format remains subject to the shared persistence model.

### 5.4. Listing and Pagination

| Parameter  | Type    | Default  |
| ---------- | ------- | -------- |
| search     | string  | Optional |
| iesId      | string  | Optional |
| programId  | string  | Optional |
| status     | enum    | Optional |
| cohortYear | integer | Optional |
| page       | integer | 1        |
| limit      | integer | 20       |

The maximum page size is 100 records.

The planned response contains a data array and pagination metadata, including page, limit, total, and totalPages.

Institutional access restrictions must be applied independently of client-provided filters.

### 5.5. Status Update

Required fields:

- status
- reason
- effectiveDate

The currently defined provisional statuses are:

- ACTIVE
- DEFERRED
- SUSPENDED
- BENEFIT_LOST
- WITHDRAWN
- GRADUATED
- CONDONED

Business rules and permitted status transitions remain pending.

## 6. HTTP Responses

| Status | Description                    | Status of Implementation |
| ------ | ------------------------------ | ------------------------ |
| 200    | Successful retrieval or update | Documented               |
| 201    | Successful registration        | Documented               |
| 400    | Invalid request data           | Implemented              |
| 501    | Persistence not implemented    | Implemented temporarily  |

Every route requires a session (401 without a token) and the `estudiantes:gestionar` permission (403 otherwise).

Valid requests currently return HTTP 501.

Validation failures return HTTP 400.

No records are persisted, and no simulated beneficiaries or mock persistence mechanisms are used.

## 7. Swagger / OpenAPI

The API contract is dynamically generated from controller decorators and Zod schemas.

- Swagger UI: http://localhost:3002/api/docs
- OpenAPI JSON: http://localhost:3002/api/docs-json

No static OpenAPI document is maintained.

## 8. Automated Testing

| Component                   | Passed Tests |
| --------------------------- | -----------: |
| Registration schema         |           11 |
| Beneficiary response schema |           13 |
| Error schemas               |            8 |
| Update schema               |           11 |
| Identifier schema           |            5 |
| Query schema                |           11 |
| Status update schema        |            6 |
| Paginated response schema   |            4 |
| Controller                  |            1 |
| Service                     |            1 |
| HTTP end-to-end tests       |           17 |
| **Total**                   |       **88** |

All 88 beneficiary module tests passed during the December 11, 2026 review.

The full project contains 90 passing tests.

### Verification Commands

- `npm run lint`
- `npm test`
- `npm run test:e2e`
- `npm run build`

Current tests verify validation and temporary HTTP behavior. Persistence, authorization, and business rule tests must be added during integration.

## 9. Security Considerations

- Strict request schemas.
- Rejection of unauthorized request properties.
- Input normalization.
- Pagination limits.
- Structured validation errors.
- No simulated persistence.
- No direct dependency on Better Auth internals.

Authentication, role-based authorization, institutional access restrictions, audit logging, and personal data protection must be completed before production deployment.

## 10. Pending Implementation

- Bulk beneficiary import through Excel.
- Persistent database operations.
- Duplicate document validation.
- Institution and academic program validation.
- Grading model association.
- Business rules for academic data updates.
- Status transition validation.
- Authentication and authorization integration.
- Institutional scope enforcement.
- Student account provisioning.
- Initial risk status integration.
- Audit and traceability integration.
- Database-backed integration tests.
- Frontend contract validation.

The final scope and ownership of cross-module operations must be confirmed against the user story acceptance criteria.

## 11. Development History

### December 10, 2026

- Initial beneficiary registration API contract.
- Zod request and response schemas.
- Structured validation errors.
- Swagger documentation.
- Initial 42 automated tests.

### December 11, 2026

- Partial beneficiary updates.
- Individual beneficiary retrieval.
- Listing, filtering, and pagination.
- Beneficiary status update.
- Extended Swagger documentation.
- Automated test coverage increased to 88 beneficiary module tests.

## 12. Current Status

The beneficiary management API contract and structural validation layer are implemented for five endpoints.

The user story remains in progress until persistence, authorization, bulk import, business rules, and required integrations are completed and verified.
