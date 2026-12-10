# HU-006 — Beneficiary Registration and Management

## 1. General Information

| Property             | Value                                            |
| -------------------- | ------------------------------------------------ |
| Project              | Beca de tu Vida                                  |
| User Story           | BDV-006                                          |
| Product Backlog Item | 2043                                             |
| Backend Developer    | Valery                                           |
| Branch               | feat/hu-06-registro-administracion-beneficiarios |
| Status               | In Progress                                      |

## 2. Objective

Develop the backend functionalities related to beneficiary registration and management for the Beca de tu Vida program, following a modular architecture, runtime data validation, and API contracts documented through Swagger/OpenAPI.

## 3. Technology Stack

- NestJS
- TypeScript
- Zod
- Swagger / OpenAPI
- Vitest
- Supertest
- Docker

## 4. Module Architecture

The `beneficiaries` module follows a modular architecture with separation of concerns.

| Component  | Responsibility                                              |
| ---------- | ----------------------------------------------------------- |
| Controller | HTTP request handling and API documentation.                |
| Service    | Business logic and operation processing.                    |
| Schemas    | Data structure definition and runtime validation using Zod. |
| DTOs       | TypeScript types inferred from Zod schemas.                 |
| Tests      | Automated verification of module behavior.                  |

## 5. Implemented Features

### 5.1. Individual Beneficiary Registration

**Endpoint:** `POST /beneficiaries`

**Content-Type:** `application/json`

The endpoint currently supports receiving, validating, and normalizing individual beneficiary registration data.

The implemented validations include:

- Required fields.
- Data type validation.
- Email format validation.
- Phone number format validation.
- Valid ISO date format.
- Positive integer semester values.
- String length restrictions.
- Leading and trailing whitespace removal.
- Rejection of unknown properties.

### 5.2. Request Fields

| Field           | Type    | Required     | Validation                      |
| --------------- | ------- | ------------ | ------------------------------- |
| fullName        | string  | Yes          | 1–150 characters, trimmed       |
| documentNumber  | string  | provided Yes | 1–30 characters, trimmed        |
| email           | string  | Yes          | Valid email address             |
| phone           | string  | Yes          | 7–15 digits, optional leading + |
| originSchool    | string  | Yes          | 1–200 characters, trimmed       |
| iesId           | string  | Yes          | Non-empty identifier            |
| programId       | string  | Yes          | Non-empty identifier            |
| currentSemester | integer | Yes          | Minimum value: 1                |
| admissionDate   | string  | Yes          | YYYY-MM-DD                      |
| cohortYear      | integer | Yes          | Between 1900 and 9999           |

### 5.3. HTTP Responses

| Status Code         | Description                         | Implementation Status               |
| ------------------- | ----------------------------------- | ----------------------------------- |
| 201 Created         | Beneficiary successfully registered | Documented — implementation pending |
| 400 Bad Request     | Invalid input data                  | Implemented                         |
| 501 Not Implemented | Persistence is not implemented      | Implemented temporarily             |

Valid requests currently return HTTP 501, indicating that the submitted data passed validation but was not stored.

No mock responses, simulated records, or temporary persistence mechanisms are used.

### 5.4. Validation Error Example

```json
{
  "message": [
    "email: Invalid email address",
    "currentSemester: Too small: expected number to be >=1"
  ],
  "error": "Bad Request",
  "statusCode": 400
}
```

Multiple validation errors may be returned within a single request.

Frontend applications should handle the message array without relying on the exact wording of individual validation messages.

### 5.5. Valid Request — Current Response

```json
{
  "message": "Beneficiary persistence is not implemented yet.",
  "error": "Not Implemented",
  "statusCode": 501
}
```

This response must not be interpreted as a successful beneficiary registration.

## 6. Frontend API Contract

The API contract is automatically generated from Zod schemas and Swagger decorators.

Once the backend is running, the documentation is available at:

| Resource     | URL                            |
| ------------ | ------------------------------ |
| Swagger UI   | http://localhost:3002/api      |
| OpenAPI JSON | http://localhost:3002/api-json |

The API contract includes:

- HTTP methods and endpoint paths.
- Request body schemas.
- Required properties.
- Data types and validation constraints.
- Response schemas.
- HTTP status codes.
- Error response structures.

The Zod schemas and controller definitions are the primary source of the API contract.

No static OpenAPI JSON file is maintained in the repository to avoid documentation inconsistencies and duplication.

## 7. Automated Testing

### 7.1. Test Results

| Component                    | Passed Tests |
| ---------------------------- | -----------: |
| Request schema               |           11 |
| Response schema              |           13 |
| Error schemas                |            8 |
| Controller                   |            1 |
| Service                      |            1 |
| HTTP end-to-end module tests |            8 |
| **Total**                    |       **42** |

All 42 tests passed successfully.

The NestJS application also compiled without errors.

### 7.2. Run Unit Tests

```bash
npx vitest run src/beneficiaries/
```

### 7.3. Run End-to-End Tests

```bash
npm run test:e2e -- test/beneficiaries.e2e-spec.ts
```

###
