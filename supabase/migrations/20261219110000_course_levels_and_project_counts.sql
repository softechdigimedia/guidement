-- Course level curriculum and course overview counters
ALTER TABLE public.sections
  ADD COLUMN IF NOT EXISTS level TEXT NOT NULL DEFAULT 'beginner';

ALTER TABLE public.sections
  DROP CONSTRAINT IF EXISTS sections_level_check;
ALTER TABLE public.sections
  ADD CONSTRAINT sections_level_check
  CHECK (level IN ('beginner', 'intermediate', 'advanced'));

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS case_study_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS project_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.courses
  DROP CONSTRAINT IF EXISTS courses_case_study_count_check,
  DROP CONSTRAINT IF EXISTS courses_project_count_check;
ALTER TABLE public.courses
  ADD CONSTRAINT courses_case_study_count_check CHECK (case_study_count >= 0),
  ADD CONSTRAINT courses_project_count_check CHECK (project_count >= 0);

-- Allow Admin and Super Admin to manage course chapters/sections as well as instructors.
DROP POLICY IF EXISTS "Instructors can manage sections" ON public.sections;
CREATE POLICY "Instructors and admins can manage sections" ON public.sections
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_id
      AND (c.instructor_id = auth.uid()
        OR public.has_role(auth.uid(), 'admin'::public.app_role)
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_id
      AND (c.instructor_id = auth.uid()
        OR public.has_role(auth.uid(), 'admin'::public.app_role)
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  )
);
