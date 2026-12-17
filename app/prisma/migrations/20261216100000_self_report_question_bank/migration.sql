-- =============================================================================
-- HU-14: bank of preset self-report questions, their options, and the trend
-- bands of each form version. Additive only: no existing row changes.
--
-- The 26 questions and the options observed in auto-reportes.xlsx are loaded
-- here, so every environment has the same bank. Their scores stay NULL: no
-- scoring is approved yet, and without scores no trend can be calculated.
-- "Nunca" comes from the functional design (F8.2); the workbook shows the other
-- four frequencies.
-- =============================================================================

-- CreateEnum
CREATE TYPE "SelfReportResponseType" AS ENUM ('FREQUENCY', 'INTENSITY', 'BINARY', 'OPEN_TEXT');

-- AlterTable
ALTER TABLE "self_report_forms" ADD COLUMN     "trend_bands" JSONB;

-- CreateTable
CREATE TABLE "self_report_questions" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "text" VARCHAR(500) NOT NULL,
    "response_type" "SelfReportResponseType" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "scored" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL,
    "condition_option_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "self_report_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "self_report_options" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "value" VARCHAR(50) NOT NULL,
    "score" DECIMAL(5,2),
    "display_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "self_report_options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "self_report_questions_code_key" ON "self_report_questions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "self_report_questions_display_order_key" ON "self_report_questions"("display_order");

-- CreateIndex
CREATE INDEX "self_report_questions_condition_option_id_idx" ON "self_report_questions"("condition_option_id");

-- CreateIndex
CREATE UNIQUE INDEX "self_report_options_question_id_value_key" ON "self_report_options"("question_id", "value");

-- CreateIndex
CREATE UNIQUE INDEX "self_report_options_question_id_display_order_key" ON "self_report_options"("question_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "self_report_options_question_id_id_key" ON "self_report_options"("question_id", "id");

-- AddForeignKey
ALTER TABLE "self_report_questions" ADD CONSTRAINT "self_report_questions_condition_option_id_fkey" FOREIGN KEY ("condition_option_id") REFERENCES "self_report_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_report_options" ADD CONSTRAINT "self_report_options_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "self_report_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddCheck
ALTER TABLE "self_report_questions" ADD CONSTRAINT "self_report_questions_display_order_check" CHECK ("display_order" > 0);
-- An open answer has no option, so it cannot count in the average.
ALTER TABLE "self_report_questions" ADD CONSTRAINT "self_report_questions_open_text_scored_check" CHECK ("response_type" <> 'OPEN_TEXT' OR NOT "scored");
ALTER TABLE "self_report_options" ADD CONSTRAINT "self_report_options_display_order_check" CHECK ("display_order" > 0);
ALTER TABLE "self_report_options" ADD CONSTRAINT "self_report_options_score_check" CHECK ("score" IS NULL OR "score" >= 0);

-- Bank of preset questions (Q01 to Q26), with stable ids.
INSERT INTO "self_report_questions" ("id", "code", "text", "response_type", "required", "scored", "display_order", "updated_at")
VALUES
  ('srq-01', 'Q01', 'He recibido información clara sobre mis obligaciones como beneficiario.', 'FREQUENCY', true, true, 1, now()),
  ('srq-02', 'Q02', 'He accedido a los apoyos ofrecidos por la universidad cuando los he solicitado.', 'FREQUENCY', true, true, 2, now()),
  ('srq-03', 'Q03', '¿La beca está contribuyendo a alcanzar las metas de tu proyecto de vida?', 'INTENSITY', true, true, 3, now()),
  ('srq-04', 'Q04', 'Los canales institucionales (correo, plataforma, bienestar universitario) responden oportunamente a mis solicitudes.', 'FREQUENCY', true, true, 4, now()),
  ('srq-05', 'Q05', 'Considero que los recursos de la beca cubren lo necesario para mi continuidad académica.', 'INTENSITY', true, true, 5, now()),
  ('srq-06', 'Q06', 'Duermo al menos 6 horas al día.', 'FREQUENCY', true, true, 6, now()),
  ('srq-07', 'Q07', 'Me alimento de forma regular y suficiente.', 'FREQUENCY', true, true, 7, now()),
  ('srq-08', 'Q08', 'Realizo algún tipo de actividad física (caminar, deporte o ejercicio) al menos 3 veces por semana.', 'FREQUENCY', true, true, 8, now()),
  ('srq-09', 'Q09', 'He acudido a servicios médicos cuando he tenido problemas salud.', 'FREQUENCY', true, true, 9, now()),
  ('srq-10', 'Q10', 'Tomo descansos durante mis jornadas de estudio (pausas breves para recuperar energía).', 'FREQUENCY', true, true, 10, now()),
  ('srq-11', 'Q11', 'Cuento con apoyo de personas cercanas cuando tengo problemas o preocupaciones.', 'FREQUENCY', true, true, 11, now()),
  ('srq-12', 'Q12', 'Cuento con apoyo práctico (ayuda con tareas, transporte, dinero, etc.) de mi familia o allegados.', 'FREQUENCY', true, true, 12, now()),
  ('srq-13', 'Q13', 'He asistido a actividades o espacios en la universidad que me ayudan a relacionarme con otros estudiantes.', 'FREQUENCY', true, true, 13, now()),
  ('srq-14', 'Q14', 'En momentos de tensión cuento con herramientas para controlar el estrés (respiración, pausa, hablar con alguien).', 'FREQUENCY', true, true, 14, now()),
  ('srq-15', 'Q15', 'He recibido apoyo o acompañamiento de parte de mi universidad.', 'BINARY', true, true, 15, now()),
  ('srq-16', 'Q16', 'He experimentado una mejora en mi estado de ánimo tras recibir apoyo o acompañamiento institucional.', 'FREQUENCY', true, true, 16, now()),
  ('srq-17', 'Q17', 'Siento que necesito más apoyo emocional para cumplir mis obligaciones académicas.', 'BINARY', true, true, 17, now()),
  ('srq-18', 'Q18', '¿Qué tipo de apoyo?', 'OPEN_TEXT', false, false, 18, now()),
  ('srq-19', 'Q19', 'He realizado actividades de planificación (cronograma, listas de tareas) para avanzar en mis metas académicas.', 'FREQUENCY', true, true, 19, now()),
  ('srq-20', 'Q20', 'Encuentro en mi familia y círculo cercano apoyo y motivación para llevar con éxito mis estudios.', 'FREQUENCY', true, true, 20, now()),
  ('srq-21', 'Q21', 'He asistido regularmente a clases y actividades académicas programadas.', 'FREQUENCY', true, true, 21, now()),
  ('srq-22', 'Q22', 'Conozco cómo acceder acompañamiento o tutorías para alcanzar el promedio exigido para mantener la beca en el presente periodo académico.', 'BINARY', true, true, 22, now()),
  ('srq-23', 'Q23', 'Busco recursos (tutorías, materiales) para mejorar mi rendimiento académico.', 'FREQUENCY', true, true, 23, now()),
  ('srq-24', 'Q24', 'Dedico tiempo a planificar mi futuro profesional.', 'FREQUENCY', true, true, 24, now()),
  ('srq-25', 'Q25', 'Creo que mi formación actual es relevante para contribuir a mi comunidad.', 'INTENSITY', true, true, 25, now()),
  ('srq-26', 'Q26', 'He buscado información sobre oportunidades laborales o de continuidad académica relacionadas con mi carrera.', 'INTENSITY', true, true, 26, now())
ON CONFLICT ("id") DO NOTHING;

-- Options of each closed question, by response type. Ids: <question id>-<value>.
INSERT INTO "self_report_options" ("id", "question_id", "label", "value", "display_order", "updated_at")
SELECT q."id" || '-' || lower(replace(o."value", '_', '-')), q."id", o."label", o."value", o."position", now()
FROM "self_report_questions" q
JOIN (VALUES
  ('FREQUENCY', 'ALWAYS', 'Siempre', 1),
  ('FREQUENCY', 'FREQUENTLY', 'Frecuentemente', 2),
  ('FREQUENCY', 'SOMETIMES', 'A veces', 3),
  ('FREQUENCY', 'RARELY', 'Rara vez', 4),
  ('FREQUENCY', 'NEVER', 'Nunca', 5),
  ('INTENSITY', 'A_LOT', 'Mucho', 1),
  ('INTENSITY', 'QUITE_A_LOT', 'Bastante', 2),
  ('INTENSITY', 'FAIR', 'Regular', 3),
  ('BINARY', 'YES', 'Sí', 1),
  ('BINARY', 'NO', 'No', 2)
) AS o("response_type", "value", "label", "position")
  ON o."response_type" = q."response_type"::text
WHERE q."id" LIKE 'srq-%'
ON CONFLICT ("id") DO NOTHING;

-- Q18 ("¿Qué tipo de apoyo?") is asked only after "Sí" in Q17.
UPDATE "self_report_questions" SET "condition_option_id" = 'srq-17-yes', "updated_at" = now()
WHERE "id" = 'srq-18' AND "condition_option_id" IS NULL;
