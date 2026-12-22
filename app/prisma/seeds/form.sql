-- DEMO scoring of the question bank (HU-14), for development and tests only:
-- it is NOT the official scale, which is pending approval. Only empty scores
-- are filled, so an approved scoring loaded later is never overwritten.
-- Scale 0 to 4: frequency from "Siempre" (4) to "Nunca" (0), intensity
-- "Mucho" 4, "Bastante" 3, "Regular" 1, and binary "Sí" 4, "No" 0, except Q17
-- ("necesito más apoyo emocional"), scored in reverse.
UPDATE self_report_options o
SET score = CASE
      WHEN o.question_id = 'srq-17' THEN 4 - d.score
      ELSE d.score
    END,
    updated_at = now()
FROM (VALUES
  ('ALWAYS', 4), ('FREQUENTLY', 3), ('SOMETIMES', 2), ('RARELY', 1), ('NEVER', 0),
  ('A_LOT', 4), ('QUITE_A_LOT', 3), ('FAIR', 1),
  ('YES', 4), ('NO', 0)
) AS d (value, score), self_report_questions q
WHERE q.id = o.question_id AND q.scored AND o.value = d.value AND o.score IS NULL;

-- DEMO form version with the 26 questions of the bank and DEMO trend bands
-- on the 0 to 4 scale above (not the official thresholds). Like a version the
-- API publishes, it keeps a copy of each question as the bank has it now
-- (text, options and scores), so later changes to the bank do not reach it.
INSERT INTO self_report_forms (id, version, questions, trend_bands, active,created_at)
SELECT 'demo-form', 1,
       jsonb_agg(jsonb_build_object(
         'questionId', q.id, 'code', q.code, 'text', q.text,
         'responseType', q.response_type, 'required', q.required,
         'scored', q.scored, 'displayOrder', q.display_order,
         'conditionOptionId', q.condition_option_id,
         'options', coalesce((
           SELECT jsonb_agg(jsonb_build_object(
                    'id', o.id, 'label', o.label, 'value', o.value,
                    'score', o.score, 'displayOrder', o.display_order)
                  ORDER BY o.display_order)
           FROM self_report_options o WHERE o.question_id = q.id), '[]'::jsonb))
         ORDER BY q.display_order),
       '[{"trend": "ON_ALERT", "minimum": 0}, {"trend": "NEUTRAL", "minimum": 1.5},
         {"trend": "POSITIVE", "minimum": 2.5}, {"trend": "VERY_POSITIVE", "minimum": 3.5}]',
       true, '2023-01-05T15:00Z'
FROM self_report_questions q
HAVING count(*) > 0
ON CONFLICT DO NOTHING;

