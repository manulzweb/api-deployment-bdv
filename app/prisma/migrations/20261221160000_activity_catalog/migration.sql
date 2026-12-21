-- Activity catalog of the condonation plan (HU-15, functional design F9). The
-- development seeds do not run in production, and a plan needs an activity.
INSERT INTO activity_catalog (id, name, is_other)
VALUES
  ('activity-workshops', 'Talleres', false),
  ('activity-fairs', 'Ferias', false),
  ('activity-support-days', 'Jornadas de apoyo', false),
  ('activity-academic-project', 'Presentación de proyecto académico', false),
  ('activity-research-groups', 'Semilleros', false),
  ('activity-foundations', 'Fundaciones', false),
  ('activity-other', 'Otra', true)
ON CONFLICT DO NOTHING;
