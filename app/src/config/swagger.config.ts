import { INestApplication } from '@nestjs/common';
import {
  SwaggerModule,
  DocumentBuilder,
  type OpenAPIObject,
} from '@nestjs/swagger';
import { documentErrors } from './openapi-errors.js';

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Beca de tu Vida API')
    .setDescription('Backend API of the Beca de tu Vida platform.')
    .setVersion('1.0')
    .addServer('/')
    .addTag('auth', 'Authentication and session routes')
    .addTag('Beneficiaries', 'Beneficiary registration and management')
    .addTag(
      'Condonation plans',
      'Condonation plans: proposal, review, execution and evaluation',
    )
    .addTag('IES', 'Higher education institutions')
    .addTag('Alert actions', 'Follow-up actions of risk alerts')
    .addTag('Programs', 'Academic programs of each IES')
    .addTag('Academic Periods', 'Academic periods and their deadlines per IES')
    .addTag(
      'Grading Models',
      'Grading models, their versions and the IES using them',
    )
    .addTag(
      'Academic Tracking',
      'Student tracking records, cutoff grades, metrics and consolidated views',
    )
    .addTag(
      'Promotions',
      'Student promotion evaluations, exception approvals and execution',
    )
    .addTag(
      'Wellbeing',
      'Wellbeing and life-project indicators of the tracking records',
    )
    .addTag(
      'Self-report configuration',
      'Question bank and form versions of the self-reports (administrators only)',
    )
    .addTag(
      'Self-reports',
      'Student self-reports: availability, submission, queries and export',
    )
    .addTag('Evidences', 'Supporting files of each beneficiary and period')
    .addTag('Audit', 'Audit log')
    .addTag('Dashboard', 'Program analytics')
    .addTag(
      'Reports',
      'Institutional report exports generated in the background',
    )
    .addTag('Risk', 'Beneficiary risk assessments and institutional policies')
    .addTag('Health', 'Liveness check')
    .addTag('Users', 'User accounts, roles and access (administrators only)')
    .addBearerAuth()
    .build();
  return documentErrors(SwaggerModule.createDocument(app, config));
}

export function swaggerConfig(app: INestApplication): void {
  SwaggerModule.setup('api/docs', app, () => createOpenApiDocument(app));
}
