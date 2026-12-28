# Reglas de negocio

Estados del beneficiario y del plan, y cálculo del riesgo y de la promoción.

## Estados del beneficiario y del plan de condonación

```mermaid
stateDiagram-v2
  state "Beneficiario" as B {
    [*] --> ACTIVE
    ACTIVE --> SUSPENDED: suspensión o aplazamiento
    SUSPENDED --> ACTIVE: reactivación
    ACTIVE --> WITHDRAWN: retiro
    SUSPENDED --> WITHDRAWN: retiro o pérdida del beneficio
    WITHDRAWN --> SUSPENDED: la Secretaría revierte la pérdida
    ACTIVE --> GRADUATED: promoción final
  }
  state "Plan de condonación" as P {
    [*] --> DRAFT
    DRAFT --> IN_REVIEW: enviar
    IN_REVIEW --> REJECTED: rechazar
    REJECTED --> IN_REVIEW: corregir y reenviar
    IN_REVIEW --> APPROVED: aprobar
    APPROVED --> IN_PROGRESS: ejecutar
    IN_PROGRESS --> REPORT_SUBMITTED: enviar informe
    REPORT_SUBMITTED --> COMPLETED: evaluar
    REPORT_SUBMITTED --> PARTIAL: evaluar
    REPORT_SUBMITTED --> NOT_COMPLETED: evaluar
    PARTIAL --> ANNULLED: anular
    NOT_COMPLETED --> ANNULLED: anular
  }
```

- **Causas:** `SUSPENDED` admite `SUSPENSION` o `DEFERRAL`; `WITHDRAWN`, `WITHDRAWAL` o `BENEFIT_LOSS`; `GRADUATED`, `GRADUATION` o `CONDONATION`.
- **Pérdida del beneficio:** solo desde `SUSPENDED` con causa `SUSPENSION`, y solo la registra el administrador. La revierten el administrador o el supervisor.
- **Egreso:** llega por la promoción, o a mano por el administrador.
- **Condonación:** certificar un plan `COMPLETED` no cambia el estado `GRADUATED`; cambia la causa a `CONDONATION`. Los demás planes deben estar `COMPLETED` o `ANNULLED`.
- **Anulación:** también se puede anular desde cualquier estado anterior al resultado. Un plan `COMPLETED` no se anula.

## Riesgo y promoción

```mermaid
flowchart TB
  n["Notas y métricas"] -->|"al guardar"| eng
  o["Bienestar, autorreportes,<br/>evidencias y planes"] -->|"trigger y cola"| eng
  eng["RiskEngine<br/>nivel por dimensión"] --> gen["Nivel general<br/>el peor o ponderado"]
  gen --> ale["Abre, actualiza<br/>o cierra la alerta"]

  cie(["Periodo o IES cerrados"]) --> fic{"¿Ficha<br/>cerrada?"}
  fic -->|"sí"| blo{"¿Incumple una<br/>regla bloqueante?"}
  fic -->|"no"| noe["NOT_ELIGIBLE"]
  blo -->|"sí"| noe
  blo -->|"no"| inf{"¿Incumple una informativa<br/>o está AT_RISK?"}
  inf -->|"no"| eli["ELIGIBLE"]
  inf -->|"sí"| req["REQUIRES_DECISION"]
  noe -->|"sin excepción"| nop["No avanza<br/>alerta y plan de mejora"]
  noe -->|"excepción aprobada<br/>por el administrador"| ava["Avanza de semestre,<br/>o GRADUATED si era el último"]
  req -->|"decisión: no"| nop
  req -->|"decisión: sí"| ava
  eli --> ava

  nop -.->|"recalcula"| eng
  ava -.->|"recalcula"| eng
```

- **Umbrales provisionales:** el diseño funcional solo fija un ejemplo para la nota (menos de 64, alto; hasta 75, moderado). El resto lo puso el equipo y falta validarlo con el programa.
- Solo se sigue el riesgo de beneficiarios `ACTIVE` o `SUSPENDED`.
- Si no hay reglas de promoción configuradas, decide el resultado académico: `PASSED`, `AT_RISK` o `FAILED`.
