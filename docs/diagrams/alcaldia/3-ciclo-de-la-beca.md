# 3. Ciclo completo de la beca

Cómo avanza un beneficiario, desde el registro hasta la condonación.

```mermaid
flowchart LR
  a["1. Preparación<br/><b>Administrador</b><br/>registra la institución y<br/>abre el periodo académico"]
  b["2. Registro<br/><b>Institución</b><br/>inscribe a los beneficiarios"]
  c["3. Seguimiento<br/><b>Institución y estudiante</b><br/>notas, bienestar, autorreportes<br/>y alertas de riesgo"]
  d{"4. Cierre<br/><b>Administrador</b><br/>¿cumple las reglas<br/>de promoción?"}
  e["Pasa al siguiente<br/>semestre"]
  f["No avanza: alerta<br/>y plan de mejora"]
  g["5. Egreso"]
  h["6. Plan de condonación<br/><b>Institución</b><br/>actividades, evidencias<br/>e informe"]
  i["7. Evaluación<br/><b>Secretaría</b>"]
  j["8. Condonación<br/><b>Administrador</b><br/>la certifica"]

  a --> b --> c --> d
  d -->|"sí"| e
  d -->|"no"| f
  d -->|"sí, último semestre"| g
  e -->|"nuevo periodo"| c
  f -->|"nuevo periodo"| c
  g --> h --> i --> j
```

- Una suspensión o un retiro pueden ocurrir en cualquier momento del seguimiento. Los estados están en [reglas de negocio](../tecnico/reglas.md).
- Quien no cumple las reglas puede avanzar si el administrador aprueba una excepción.
- El plan de condonación se muestra después del egreso porque así es el recorrido normal del programa.
