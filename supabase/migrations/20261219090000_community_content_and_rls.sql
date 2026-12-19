-- Guidement Community: persistent admin announcements, workshops/events and student Q&A.
-- Uses the existing course_workshops and course_events tables; no duplicate event tables.

CREATE TABLE IF NOT EXISTS public.course_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  is_published BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS course_announcements_course_published_idx
  ON public.course_announcements(course_id, is_published, published_at DESC);

-- Existing forum tables are part of the generated database contract. These guards
-- make the migration safe for environments where they have not yet been created.
CREATE TABLE IF NOT EXISTS public.forum_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  is_locked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.forum_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES public.forum_threads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.forum_threads
  ADD COLUMN IF NOT EXISTS post_type TEXT NOT NULL DEFAULT 'discussion';
ALTER TABLE public.forum_threads
  DROP CONSTRAINT IF EXISTS forum_threads_post_type_check;
ALTER TABLE public.forum_threads
  ADD CONSTRAINT forum_threads_post_type_check CHECK (post_type IN ('discussion', 'question'));

-- Reuse the Course Player Hub tables, creating them only on installations where
-- they are not present yet. Existing records and table definitions are preserved.
CREATE TABLE IF NOT EXISTS public.course_workshops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  meeting_url TEXT,
  recording_url TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',
  host_name TEXT,
  agenda TEXT[],
  position INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.course_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  event_url TEXT,
  location TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.course_workshops ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.course_events ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS forum_threads_course_created_idx ON public.forum_threads(course_id, created_at DESC);
CREATE INDEX IF NOT EXISTS forum_replies_thread_created_idx ON public.forum_replies(thread_id, created_at);

ALTER TABLE public.course_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_workshops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_replies ENABLE ROW LEVEL SECURITY;

-- A single database-side predicate is used consistently for all admin publishing.
DROP POLICY IF EXISTS "Community admins manage announcements" ON public.course_announcements;
CREATE POLICY "Community admins manage announcements" ON public.course_announcements
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));

DROP POLICY IF EXISTS "Published announcements are readable" ON public.course_announcements;
CREATE POLICY "Published announcements are readable" ON public.course_announcements
  FOR SELECT TO anon, authenticated USING (is_published = true);

DROP POLICY IF EXISTS "Community admins manage workshops" ON public.course_workshops;
CREATE POLICY "Community admins manage workshops" ON public.course_workshops
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));
DROP POLICY IF EXISTS "Active workshops are readable" ON public.course_workshops;
CREATE POLICY "Active workshops are readable" ON public.course_workshops
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS "Community admins manage events" ON public.course_events;
CREATE POLICY "Community admins manage events" ON public.course_events
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));
DROP POLICY IF EXISTS "Active events are readable" ON public.course_events;
CREATE POLICY "Active events are readable" ON public.course_events
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS "Community threads are readable" ON public.forum_threads;
CREATE POLICY "Community threads are readable" ON public.forum_threads
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Signed in learners can create threads" ON public.forum_threads;
CREATE POLICY "Signed in learners can create threads" ON public.forum_threads
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Authors or admins can delete threads" ON public.forum_threads;
CREATE POLICY "Authors or admins can delete threads" ON public.forum_threads
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));
DROP POLICY IF EXISTS "Community admins can moderate threads" ON public.forum_threads;
CREATE POLICY "Community admins can moderate threads" ON public.forum_threads
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));

DROP POLICY IF EXISTS "Community replies are readable" ON public.forum_replies;
CREATE POLICY "Community replies are readable" ON public.forum_replies
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Learners can reply to unlocked threads" ON public.forum_replies;
CREATE POLICY "Learners can reply to unlocked threads" ON public.forum_replies
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND EXISTS (
      SELECT 1 FROM public.forum_threads t WHERE t.id = thread_id AND t.is_locked = false
    )
  );
DROP POLICY IF EXISTS "Authors or admins can delete replies" ON public.forum_replies;
CREATE POLICY "Authors or admins can delete replies" ON public.forum_replies
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));
DROP POLICY IF EXISTS "Community admins can update replies" ON public.forum_replies;
CREATE POLICY "Community admins can update replies" ON public.forum_replies
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));

-- Explicit API privileges; RLS above remains the authorization boundary.
GRANT SELECT ON public.course_announcements TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.course_announcements TO authenticated;
GRANT SELECT ON public.course_workshops, public.course_events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.course_workshops, public.course_events TO authenticated;
GRANT SELECT ON public.forum_threads, public.forum_replies TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.forum_threads, public.forum_replies TO authenticated;
