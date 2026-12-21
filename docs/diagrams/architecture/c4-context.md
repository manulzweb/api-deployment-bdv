# C4 nivel 1: contexto

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Explicación en [system-context.md](../../architecture/system-context.md).

```mermaid
flowchart TB
  admin["Administrador (ADMIN)<br/>[Persona]"]
  sup["Supervisor (SUPERVISOR)<br/>[Persona]"]
  ies["Operador de IES (IES_OPERATOR)<br/>[Persona]"]
  stu["Estudiante becario (STUDENT)<br/>[Persona]"]
  dba["Operador de base de datos<br/>[Persona]"]
  web["Frontend web<br/>[Sistema externo, fuera de este repositorio]"]
  bdv["Beca de tu Vida - backend<br/>[Sistema]"]
  smtp["Servidor SMTP<br/>[Sistema externo]"]

  admin --> web
  sup --> web
  ies --> web
  stu --> web
  web -->|"HTTPS/JSON: /api/v1 y /api/auth"| bdv
  dba -->|"CLI risk:policy, migraciones"| bdv
  bdv -->|"SMTP"| smtp
  smtp -->|"correos con enlaces al frontend"| admin
  smtp --> ies
  smtp --> stu
```
