# Diagrama de clases: puertos, DAO y adaptadores

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Solo las abstracciones y adaptadores principales. Los enlaces puerto → implementación se hacen en los `*.module.ts`; las firmas están en [`common/ports`](../../../app/src/common/ports/).

## Puertos compartidos

```mermaid
classDiagram
  class EventPublisher {
    <<abstract>>
    +publish(name, payload)
  }
  class EventSubscriber {
    <<abstract>>
    +subscribe(name, handler)
  }
  class InProcessEventPublisher
  EventPublisher <|-- InProcessEventPublisher
  EventSubscriber <|.. InProcessEventPublisher

  class TransactionRunner {
    <<abstract>>
    +run(work)
  }
  class TenantTransactionRunner {
    <<abstract>>
    +run(iesId, work)
  }
  TransactionRunner <|-- PrismaTransactionRunner
  TenantTransactionRunner <|-- PrismaTenantTransactionRunner
  PrismaTransactionRunner --> PrismaService
  PrismaTenantTransactionRunner --> TenantPrismaService
  TenantPrismaService --> PrismaService
  TenantPrismaService --> DatabasePool
  PrismaService --> DatabasePool

  class AuditLogger {
    <<abstract>>
    +record(entry, tx)
  }
  class AuditLogWriter {
    <<abstract>>
    +record(input, tx)
  }
  AuditLogger <|-- PrismaAuditLogger
  AuditLogWriter <|.. AuditService
  AuditInterceptor --> AuditLogWriter

  class FileStorage {
    <<abstract>>
    +write(file, content)
    +open(file)
    +remove(file)
  }
  class IesFolders {
    <<abstract>>
    +create(folder)
    +hasFiles(folder)
  }
  FileStorage <|-- LocalFileStorage
  IesFolders <|.. LocalFileStorage
```

## Puertos de riesgo

```mermaid
classDiagram
  class RiskEvaluator {
    <<abstract>>
    +evaluateAcademicRisk(request, tx)
  }
  class PromotionRiskEvaluator {
    <<abstract>>
    +evaluatePromotionRisk(request, tx)
  }
  class StudentRiskRefresher {
    <<abstract>>
    +refresh(student, tx)
  }
  RiskEvaluator <|-- RiskEngine
  PromotionRiskEvaluator ..> RiskEngine : useFactory en PromotionsModule
  StudentRiskRefresher ..> RiskEngine : useFactory en SelfReportsModule
  TrackingContextService --> RiskEvaluator
  PromotionExecutionService --> PromotionRiskEvaluator
  SelfReportsService --> StudentRiskRefresher
  RiskWorker --> RiskEngine
  RiskEngine --> RiskDao
  RiskEngine --> TenantTransactionRunner
  RiskDao <|-- PrismaRiskDao
```

## Patrón DAO y directorios entre módulos

```mermaid
classDiagram
  class IesDao {
    <<abstract>>
  }
  IesDao <|-- PrismaIesDao
  IesService --> IesDao

  class UsersDao {
    <<abstract>>
  }
  UsersDao <|-- BetterAuthUsersDao
  UsersDao <|-- InMemoryUsersDao : solo pruebas

  class GradingModelAvailability {
    <<abstract>>
  }
  GradingModelAvailability <|-- AssignedGradingModelAvailability
  GradingModelAvailability <|-- PendingGradingModelAvailability
  IesService --> GradingModelAvailability

  IesDirectory <|-- IesServiceDirectory
  ProgramDirectory <|-- ProgramsServiceDirectory
  BeneficiaryDirectory <|-- BeneficiariesServiceDirectory
  SelfReportBeneficiaryLookup <|-- BeneficiariesServiceLookup
  AccountInvitation <|-- PasswordLinkInvitation
  GradeCalculator <|-- PureGradeCalculator

  class SessionDao
  class UserDao
  class ClosureDao
  class ImprovementDao
  note for SessionDao "DAO concretos, sin clase abstracta:\nSessionDao, UserDao, ClosureDao, ImprovementDao"
```
