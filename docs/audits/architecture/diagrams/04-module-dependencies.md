# Dependencias entre módulos. Actual (medido; se omiten las 15 hacia auth)

```mermaid
flowchart LR
  academic_periods[academic-periods]
  academic_tracking[academic-tracking]
  alert_actions[alert-actions]
  audit[audit]
  auth[auth]
  beneficiaries[beneficiaries]
  condonation_plans[condonation-plans]
  dashboard[dashboard]
  evidences[evidences]
  grading_models[grading-models]
  health[health]
  ies[ies]
  mail[mail]
  notifications[notifications]
  password_recovery[password-recovery]
  programs[programs]
  promotions[promotions]
  reports[reports]
  risk[risk]
  self_reports[self-reports]
  sessions[sessions]
  storage[storage]
  users[users]
  wellbeing[wellbeing]
  academic_periods --> ies
  academic_tracking --> academic_periods
  academic_tracking --> beneficiaries
  academic_tracking --> grading_models
  academic_tracking --> risk
  beneficiaries --> ies
  beneficiaries --> programs
  beneficiaries --> users
  condonation_plans --> academic_periods
  evidences --> academic_periods
  evidences --> beneficiaries
  evidences --> ies
  evidences --> storage
  grading_models --> academic_periods
  grading_models --> ies
  grading_models --> programs
  grading_models --> risk
  ies --> storage
  notifications --> academic_periods
  notifications --> mail
  notifications --> risk
  notifications --> self_reports
  password_recovery --> audit
  password_recovery --> mail
  promotions --> academic_periods
  promotions --> academic_tracking
  promotions --> beneficiaries
  promotions --> grading_models
  promotions --> risk
  promotions --> self_reports
  reports --> mail
  reports --> storage
  self_reports --> academic_periods
  self_reports --> beneficiaries
  self_reports --> risk
  users --> ies
  users --> mail
  wellbeing --> academic_tracking
```
