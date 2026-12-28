# Pruebas de seguridad

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. **Ninguna prueba se ejecutó durante esta auditoría** (sin `node_modules`, y las pruebas de integración y e2e necesitan Docker y Testcontainers). Los esqueletos de este documento no están escritos en el repositorio.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`. Estados: Confirmado, Potencial, Mitigado, No verificado, No aplicable.

## 1. Pruebas existentes (por lectura de nombres y casos, no por ejecución)

Herramientas: Vitest, supertest y Testcontainers. Los conteos de los borradores usan unidades distintas y no son comparables entre ramas (en `main` se contaron pruebas; en `develop`, archivos), por eso no se presenta una cifra de cobertura.

| Área                                                   | Archivo (relativo a `app/`)                                                  | Qué fija                                                                                                                                            | Rama      |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| CSRF                                                   | `test/csrf.e2e-spec.ts` (4 casos)                                            | Token válido, ausente, de otro navegador, alterado                                                                                                  | ambas     |
| Límite global                                          | `test/throttle.e2e-spec.ts` (1 caso)                                         | Fija el comportamiento 100/s y que `/auth/login` consume ese cupo                                                                                   | ambas     |
| Aislamiento de operadores                              | `test/operator-isolation.e2e-spec.ts` (1 caso)                               | Operador de otra IES recibe 404 en IES y periodos                                                                                                   | ambas     |
| Recuperación de contraseña                             | `test/password-recovery.e2e-spec.ts` (3 casos)                               | Mensaje uniforme, flujo con token                                                                                                                   | ambas     |
| Autenticación                                          | `auth.integration.spec.ts`, `auth.controller.spec.ts`, `auth.config.spec.ts` | JWT (`alg:none`, HS256 con clave pública, clave ajena, payload alterado), `update-user` rechaza `role`/`iesId`, cambio de rol efectivo de inmediato | ambas     |
| Autorización                                           | `access.policy.spec.ts`, deny-by-default                                     | Capa de permisos y alcance                                                                                                                          | ambas     |
| Importador                                             | `xlsx-reader.hardening.spec.ts`, `xml-scanner.spec.ts`                       | Zip bomb, entradas, macros, DOCTYPE                                                                                                                 | ambas     |
| Reglas de BD                                           | `test/database-rules.integration-spec.ts` (19) y pruebas de triggers         | Triggers de notas, fichas y modelos                                                                                                                 | ambas     |
| Beneficiarios                                          | `test/beneficiaries.e2e-spec.ts` (37), `beneficiaries.integration-spec.ts`   | CAS, auditoría en la misma transacción                                                                                                              | ambas     |
| Límite de login                                        | `login-throttle` e2e (4 casos)                                               | Bloqueo, no cuenta éxitos, solo JSON, `update-user`                                                                                                 | `develop` |
| Bienestar, evidencias, autorreportes, riesgo, exportes | e2e e integración                                                            | 403 por rol, aislamiento A/B, `notes` fuera de la bitácora, `/storage` 404                                                                          | `develop` |

## 2. Brechas (Confirmado)

- `AuditInterceptor` y `GET /audit-entries` sin pruebas; `users.e2e-spec.ts` mockea `AuditService.record` como no-op (QA-001, persiste en `develop`).
- Sesión expirada, revocada o con usuario INACTIVE a nivel HTTP; JWT manipulado a nivel HTTP.
- Aislamiento: solo un caso (IES y periodos); faltan beneficiarios, programas, dashboard y auditoría de la IES B, y estudiante A frente a estudiante B.
- Límite de login en `main`; reutilización y expiración de tokens de reset e invitación (48 h); sesiones tras el reset.
- Concurrencia: doble `open`/`close`, `approve` frente a `reject`, doble importación, dos asignaciones de modelo.
- Ausencia de pila y de PII en respuestas 4xx/5xx; indisponibilidad de DB, Redis o SMTP.
- Inmutabilidad de `audit_logs` desde la aplicación (el trigger no se prueba; las pruebas existentes crean triggers de prueba).
- `develop`: `risk-explanations` con SUPERVISOR está testeado como **permitido** (`academic-tracking.e2e-spec.ts`), lo cual contradice la política (DP-005); sin pruebas de lectura auditada, de k-anonimato ni de descarga de exportes.

## 3. Plan de regresión por hallazgo

Se asume un helper `api.as(rol)` sobre supertest y datos sintéticos. Prioridad: LG-001/QA-001, DP-005, DP-003, DP-001, ID-001 en `main`, aislamiento entre IES, sesiones, PII en bitácora.

| Hallazgo                 | Prueba                                                                                                        | Tipo           | Rama relevante                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------- |
| ID-001 / API-001         | 6 logins fallidos con el mismo correo y con IP distinta → 429 con `Retry-After`                               | e2e            | `main` (esperado rojo); `develop` (verde esperado) |
| DX-001                   | `trust proxy=1`, dos `X-Forwarded-For` → cubos distintos; arranque de producción sin `TRUST_PROXY_HOPS` falla | e2e + unitaria | `develop`                                          |
| ID-002                   | Reset invalida JWT y cookie previos (401)                                                                     | e2e            | `main`                                             |
| ID-003 / DV-003          | Operador cambia correo del estudiante; la recuperación al correo nuevo no entrega sesión sin confirmación     | e2e            | ambas                                              |
| ID-005 / API-002         | `POST /api/auth/reset-password` con `password1` → 400; solo rutas de la lista blanca responden                | e2e            | ambas                                              |
| LG-001 / DB-004          | Con `AuditLogWriter` que lanza, `PATCH /users/:id/status` no cambia el usuario y devuelve 5xx                 | e2e            | ambas                                              |
| LG-005 / DP-003 / DP-004 | `audit_logs` sin `phone`, `email`, `documentNumber` ni texto libre                                            | integración    | ambas                                              |
| DB-003                   | Como rol de aplicación, `UPDATE/DELETE/TRUNCATE` y `DISABLE TRIGGER` sobre `audit_logs` fallan con `42501`    | integración    | ambas                                              |
| DB-001                   | `rolsuper`, `rolcreaterole`, `rolbypassrls` en `false` para el rol de la API                                  | integración    | ambas                                              |
| BL-001                   | Cerrar una IES, reabrir el periodo y editar una ficha de esa IES                                              | e2e            | `main`                                             |
| BL-002 / DB-013          | `Promise.all` de dos transiciones iguales: una 200 y otra 409; un solo evento y una sola fila de auditoría    | integración    | ambas                                              |
| BL-003                   | Tras pasar a WITHDRAWN, el login del estudiante falla                                                         | e2e            | ambas                                              |
| PV-001 / DP-011          | Operador A no distingue documento existente en IES B                                                          | e2e            | ambas                                              |
| DP-001                   | `GET wellbeing-indicators` deja una fila `READ`; con writer que falla → 5xx                                   | e2e            | `develop`                                          |
| DP-005                   | SUPERVISOR en `risk-explanations` sin `physical_health` ni `emotional_social`                                 | e2e            | `develop`                                          |
| DV-001                   | Fecha futura, fuera de vigencia o exceso sobre `committedHours` → 400/409                                     | servicio       | `develop`                                          |
| DV-002                   | Tabla rol x transición del beneficiario (4 roles x 7 estados)                                                 | unitaria       | ambas                                              |
| DV-004                   | PATCH frente a `submit` nunca deja un plan IN_REVIEW con contenido distinto de su versión                     | integración    | `develop`                                          |
| DX-002                   | PDF con diccionario de ObjStm > 2 KiB → `ok:false`                                                            | unitaria       | `develop`                                          |
| DX-004                   | Subida 51 de un beneficiario en un periodo → 409/413                                                          | e2e            | `develop`                                          |
| DV-009                   | Descarga de exporte deja fila de auditoría                                                                    | e2e            | `develop`                                          |
| API-013                  | `Cache-Control: no-store` en `/api/v1/*`                                                                      | e2e            | ambas                                              |
| API-014                  | `page=9007199254740991` → 400                                                                                 | unitaria       | `main`                                             |

### Esqueletos (Vitest + supertest; no escritos en el repositorio)

```ts
// test/security-regression.e2e-spec.ts (propuesta)
describe("Autenticación", () => {
  it("ID-001: sexto login fallido para el mismo correo responde 429 aunque cambie la IP", async () => {
    for (let i = 0; i < 5; i += 1) {
      await api
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", `10.0.0.${i}`)
        .send({ email: seeded.admin.email, password: "incorrecta" })
        .expect(401);
    }
    const res = await api
      .post("/api/v1/auth/login")
      .set("X-Forwarded-For", "10.0.0.99")
      .send({ email: seeded.admin.email, password: "incorrecta" });
    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
  });
  it("ID-002: un reset de contraseña invalida el JWT previo", async () => {
    const { jwt } = await loginAs("operatorA");
    await resetPasswordFor("operatorA");
    await api
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${jwt}`)
      .expect(401);
  });
});

describe("Aislamiento y oráculos", () => {
  it("operador A no lee ni edita el beneficiario de B (404 idéntico al inexistente)", async () => {
    const other = await api.as(opA).get(`/api/v1/beneficiaries/${benB.id}`);
    const missing = await api
      .as(opA)
      .get(`/api/v1/beneficiaries/${randomId()}`);
    expect(other.status).toBe(404);
    expect(other.body).toEqual(missing.body); // API-009
  });
  it("PV-001: el duplicado en otra IES no se distingue", async () => {
    const r = await api
      .as(opA)
      .post("/api/v1/beneficiaries")
      .send(dtoWithDocumentOf(benB));
    expect(JSON.stringify(r.body)).not.toMatch(
      /already registered|ALREADY_REGISTERED/i,
    );
  });
});

describe("Bitácora", () => {
  it("LG-001: si falla el insert de auditoría, el estado del usuario no cambia", async () => {
    auditWriter.failNext();
    await api
      .as(admin)
      .patch(`/api/v1/users/${target.id}/status`)
      .send({ status: "INACTIVE", reason: "prueba" })
      .expect((r) => expect(r.status).toBeGreaterThanOrEqual(500));
    expect((await userById(target.id)).status).toBe("ACTIVE");
  });
  it("LG-005: ninguna fila contiene PII en claro", async () => {
    await api
      .as(opA)
      .patch(`/api/v1/beneficiaries/${benA.id}`)
      .send({ phone: "+570000000000" })
      .expect(200);
    expect(JSON.stringify(await auditRows())).not.toContain("+570000000000");
  });
});

describe("Concurrencia", () => {
  it("BL-002: dos POST open simultáneos: uno 200 y otro 409", async () => {
    const [a, b] = await Promise.all([openPeriod(p.id), openPeriod(p.id)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await auditRowsFor("PERIOD_OPEN", p.id)).toHaveLength(1);
  });
});
```

```ts
// test/privacy-regression.e2e-spec.ts (propuesta, develop)
it("DP-001: GET wellbeing deja traza de acceso con actor y estudiante", async () => {
  await operatorA.get(`${recordRoute}/wellbeing-indicators`).expect(200);
  expect(
    await auditRows({
      entity: "WellbeingIndicator",
      action: "READ",
      studentId,
    }),
  ).toHaveLength(1);
});
it("DP-005: SUPERVISOR no ve indicadores de bienestar en risk-explanations", async () => {
  const r = await supervisor.get(explanationRoute).expect(200);
  expect(JSON.stringify(r.body)).not.toMatch(
    /physical_health|emotional_social/,
  );
});
it("DP-003: el texto libre no entra en audit_logs", async () => {
  await operatorA
    .post(`/alerts/${alertId}/actions`)
    .send({ description: "MARCA-SINTETICA-123" })
    .expect(201);
  expect(JSON.stringify(await allAuditRows())).not.toContain(
    "MARCA-SINTETICA-123",
  );
});
it("DP-002: sin autorización vigente no se registra bienestar", async () => {
  await operatorA.post(wellbeingRoute).send(validBody).expect(409);
});
```

## 4. Pruebas pendientes de ejecutar

1. Toda la suite existente (`npm test`, `npm run test:integration`, `npm run test:e2e`): no se ejecutó en esta auditoría.
2. Las pruebas de la sección 3 (aún por escribir).
3. Verificaciones de `better-auth` que dependen de la librería instalada: atributos de cookie, límite nativo, hash, comportamiento de `JwksClient`, inventario real de `/api/auth/*`.
4. Resultados de Trivy, Gitleaks y CodeQL (inoperantes por DO-001).
5. Concurrencia con `Promise.all` (N >= 20, `DB_POOL_MAX=10`), `EXPLAIN (ANALYZE)` del dashboard y `SHOW search_path` en cada cliente Prisma.

## 5. Criterios de aceptación generales

- Cada hallazgo corregido añade una prueba que falla antes y pasa después.
- Ningún `test.skip` ni `.only`; las pruebas de seguridad no usan mocks que anulen el control probado (por ejemplo, `AuditService.record`).
- Las pruebas de aislamiento recorren cada ruta de lectura y escritura con un identificador de otra IES.

## 6. Procedimiento autorizado para ejecutar las pruebas

Solo en un entorno local o de pruebas, con datos sintéticos, y con aprobación del responsable del proyecto. No usar producción ni datos reales.

1. `cd app && npm ci` en un directorio de trabajo local; `NODE_ENV=test`. Revisar que el lockfile no cambie.
2. Docker en marcha; `npx vitest run -c vitest.config.integration.ts` (levanta PostgreSQL efímero por Testcontainers).
3. Copiar `.env.example` y completar solo valores de desarrollo generados localmente; no reutilizar valores de otros entornos.
4. Ejecutar primero las pruebas existentes para fijar la línea base; luego añadir las nuevas en una rama aparte (no en `main`) y ejecutarlas con el mismo comando.
5. Validaciones de base: `SELECT rolsuper FROM pg_roles WHERE rolname = current_user`, `SELECT conname FROM pg_constraint WHERE NOT convalidated`, `psql "sslmode=verify-full ..."` y `SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()`.
6. Para Redis (develop): levantar las dos instancias de Compose en local, comprobar `ACL LIST`, simular caída durante `changing()` y verificar 401 inmediato en otra instancia simulada.
7. Para infraestructura real (Dokploy, Traefik, TLS): solo con acceso de lectura autorizado por el propietario; sin pruebas de carga ni de fuerza bruta sobre sistemas en uso.
8. Registrar resultados con fecha, commit y comando; no pegar secretos ni datos personales en los informes.
