import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ArrowRight, Bell, CalendarDays, Clock3, GraduationCap, MessageCircle, MessagesSquare, Plus, Search, Send, Sparkles, Video } from "lucide-react";

type Course = { id: string; title: string; slug: string; updated_at: string; thumbnail_url: string | null };
type Thread = { id: string; course_id: string; user_id: string; title: string; body: string | null; post_type?: "discussion" | "question"; is_pinned: boolean; is_locked: boolean; created_at: string };
type Announcement = { id: string; course_id: string; title: string; content: string; published_at: string | null; created_at: string };
type Reply = { id: string; thread_id: string; user_id: string; body: string; created_at: string };
type SessionItem = { id: string; course_id: string; title: string; description: string | null; starts_at: string | null; ends_at: string | null; host_name?: string | null; status?: string; location?: string | null; meeting_url?: string | null; event_url?: string | null };

const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Date to be announced";

export default function Community() {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const [courseFilter, setCourseFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [activeThread, setActiveThread] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [showComposer, setShowComposer] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [newCourse, setNewCourse] = useState("");
  const [postKind, setPostKind] = useState<"discussion" | "question">("discussion");

  // Community is intentionally presented in the site's existing dark theme.
  useEffect(() => {
    document.documentElement.classList.add("dark");
    localStorage.setItem("theme", "dark");
  }, []);

  const { data: courses = [] } = useQuery({
    queryKey: ["community-page-courses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("id,title,slug,updated_at,thumbnail_url").eq("is_published", true).order("title");
      if (error) throw error;
      return (data || []) as Course[];
    },
  });
  const { data: threads = [], isLoading: threadsLoading, error: threadsError } = useQuery({
    queryKey: ["community-page-threads", courseFilter],
    queryFn: async () => {
      let query = (supabase as any).from("forum_threads").select("*").order("is_pinned", { ascending: false }).order("created_at", { ascending: false });
      if (courseFilter !== "all") query = query.eq("course_id", courseFilter);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as Thread[];
    },
  });
  const { data: replies = [] } = useQuery({
    queryKey: ["community-page-replies", activeThread],
    enabled: !!activeThread,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("forum_replies").select("*").eq("thread_id", activeThread).order("created_at");
      if (error) throw error;
      return (data || []) as Reply[];
    },
  });
  const { data: announcements = [] } = useQuery({
    queryKey: ["community-page-announcements"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("course_announcements").select("id,course_id,title,content,published_at,created_at").eq("is_published", true).order("published_at", { ascending: false }).limit(8);
      if (error) throw error;
      return (data || []) as Announcement[];
    },
  });

  const { data: workshops = [] } = useQuery({
    queryKey: ["community-page-workshops"],
    queryFn: async () => {
      const { data, error } = await supabase.from("course_workshops").select("id,course_id,title,description,starts_at,ends_at,host_name,status,meeting_url").eq("is_active", true).order("starts_at", { ascending: true }).limit(8);
      if (error) throw error;
      return (data || []) as SessionItem[];
    },
  });
  const { data: events = [] } = useQuery({
    queryKey: ["community-page-events"],
    queryFn: async () => {
      const { data, error } = await supabase.from("course_events").select("id,course_id,title,description,starts_at,ends_at,location,event_url").eq("is_active", true).order("starts_at", { ascending: true }).limit(8);
      if (error) throw error;
      return (data || []) as SessionItem[];
    },
  });

  const createThread = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Please sign in to start a discussion.");
      if (!newCourse) throw new Error("Choose a course first.");
      const title = newTitle.trim();
      const { error } = await (supabase as any).from("forum_threads").insert({ course_id: newCourse, user_id: user.id, title, body: newBody.trim() || null, post_type: postKind });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Your post is live in the community."); setNewTitle(""); setNewBody(""); setShowComposer(false); qc.invalidateQueries({ queryKey: ["community-page-threads"] }); },
    onError: (error: Error) => toast.error(error.message),
  });
  const sendReply = useMutation({
    mutationFn: async () => {
      if (!user || !activeThread) throw new Error("Sign in and select a discussion to reply.");
      const { error } = await (supabase as any).from("forum_replies").insert({ thread_id: activeThread, user_id: user.id, body: replyText.trim() });
      if (error) throw error;
    },
    onSuccess: () => { setReplyText(""); qc.invalidateQueries({ queryKey: ["community-page-replies", activeThread] }); toast.success("Reply posted."); },
    onError: (error: Error) => toast.error(error.message),
  });

  const filteredThreads = useMemo(() => threads.filter((thread) => `${thread.title} ${thread.body || ""}`.toLowerCase().includes(search.toLowerCase())), [threads, search]);
  const questions = filteredThreads.filter((thread) => thread.post_type === "question" || thread.title.startsWith("Q&A · "));
  const discussions = filteredThreads.filter((thread) => !questions.includes(thread));
  const courseName = (id: string) => courses.find((course) => course.id === id)?.title || "Course";
  const updatedCourses = [...courses].sort((a, b) => +new Date(b.updated_at) - +new Date(a.updated_at)).slice(0, 4);

  const ThreadList = ({ items }: { items: Thread[] }) => items.length ? <div className="space-y-3">{items.map((thread) => {
    const opened = activeThread === thread.id;
    return <article key={thread.id} className="rounded-2xl border border-white/10 bg-card/80 p-5 shadow-sm transition hover:border-primary/40">
      <div className="flex flex-wrap items-center gap-2">{thread.is_pinned && <Badge className="border-0 bg-primary/15 text-primary">Pinned</Badge>}{(thread.post_type === "question" || thread.title.startsWith("Q&A · ")) && <Badge variant="secondary">Question</Badge>}<span className="text-xs text-muted-foreground">{courseName(thread.course_id)}</span><span className="ml-auto text-xs text-muted-foreground">{dateLabel(thread.created_at)}</span></div>
      <h3 className="mt-3 text-lg font-semibold tracking-tight">{thread.title.replace(/^Q&A · /, "")}</h3>
      {thread.body && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{thread.body}</p>}
      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3"><span className="flex items-center gap-2 text-xs text-muted-foreground"><MessageCircle className="h-4 w-4" /> Open the thread to view replies</span><Button variant="ghost" size="sm" onClick={() => setActiveThread(opened ? null : thread.id)}>{opened ? "Hide replies" : "View discussion"}<ArrowRight className="ml-2 h-4 w-4" /></Button></div>
      {opened && <div className="mt-4 space-y-3 border-t border-white/10 pt-4">{replies.map((reply) => <div key={reply.id} className="rounded-xl bg-secondary/70 p-3"><p className="text-sm">{reply.body}</p><p className="mt-1 text-[11px] text-muted-foreground">{dateLabel(reply.created_at)}</p></div>)}{replies.length === 0 && <p className="text-sm text-muted-foreground">No replies yet. Be the first to contribute.</p>}{!thread.is_locked && <div className="flex gap-2"><Input value={replyText} onChange={(event) => setReplyText(event.target.value)} placeholder={user ? "Write a helpful reply…" : "Sign in to reply"} disabled={!user} onKeyDown={(event) => { if (event.key === "Enter" && replyText.trim()) sendReply.mutate(); }} /><Button size="icon" disabled={!user || !replyText.trim() || sendReply.isPending} onClick={() => sendReply.mutate()}><Send className="h-4 w-4" /></Button></div>}{thread.is_locked && <p className="text-xs text-muted-foreground">This discussion has been closed by a moderator.</p>}</div>}
    </article>;
  })}</div> : <div className="rounded-2xl border border-dashed border-white/15 px-6 py-12 text-center"><MessagesSquare className="mx-auto h-8 w-8 text-muted-foreground" /><p className="mt-3 font-medium">Nothing here yet</p><p className="mt-1 text-sm text-muted-foreground">Start a conversation and help your course community grow.</p></div>;

  return <main className="min-h-[calc(100vh-5rem)] bg-background text-foreground">
    <section className="relative overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_top_left,hsl(var(--primary)/.20),transparent_48%),linear-gradient(135deg,hsl(var(--background)),hsl(var(--card)))]">
      <div className="container relative py-12 md:py-16">
        <div className="max-w-3xl"><Badge className="border-0 bg-primary/15 text-primary"><Sparkles className="mr-1 h-3 w-3" /> Guidement Community</Badge><h1 className="mt-5 text-4xl font-bold tracking-tight md:text-5xl">Learn together. <span className="text-primary">Grow together.</span></h1><p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">A shared space for course conversations, learner questions, announcements, workshops and knowledge-sharing events.</p><div className="mt-7 flex flex-wrap gap-3"><Button onClick={() => { setPostKind("discussion"); setShowComposer(true); }}><Plus className="mr-2 h-4 w-4" /> Start a discussion</Button><Button variant="outline" onClick={() => { setPostKind("question"); setShowComposer(true); }}><MessageCircle className="mr-2 h-4 w-4" /> Ask a question</Button></div></div>
        <div className="mt-10 grid grid-cols-2 gap-3 md:max-w-xl"><div className="rounded-2xl border border-white/10 bg-card/70 p-4"><p className="text-2xl font-bold">{courses.length}</p><p className="mt-1 text-xs text-muted-foreground">Active courses</p></div><div className="rounded-2xl border border-white/10 bg-card/70 p-4"><p className="text-2xl font-bold">{threads.length}</p><p className="mt-1 text-xs text-muted-foreground">Community discussions</p></div></div>
      </div>
    </section>

    <section className="container py-9">
      {showComposer && <div className="mb-8 rounded-2xl border border-primary/30 bg-card p-5 shadow-lg"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold">{postKind === "question" ? "Ask the community" : "Start a discussion"}</h2><p className="text-sm text-muted-foreground">Choose the relevant course so learners can find your post.</p></div><Button variant="ghost" size="sm" onClick={() => setShowComposer(false)}>Cancel</Button></div><div className="grid gap-3 md:grid-cols-[1fr_2fr]"><Select value={newCourse} onValueChange={setNewCourse}><SelectTrigger><SelectValue placeholder="Select a course" /></SelectTrigger><SelectContent>{courses.map((course) => <SelectItem key={course.id} value={course.id}>{course.title}</SelectItem>)}</SelectContent></Select><Input value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder={postKind === "question" ? "What would you like to understand?" : "Give your discussion a clear title"} /></div><Textarea className="mt-3 min-h-24" value={newBody} onChange={(event) => setNewBody(event.target.value)} placeholder="Add context, details or what you have tried so far…" /><div className="mt-3 flex justify-end"><Button disabled={!user || !newCourse || !newTitle.trim() || createThread.isPending} onClick={() => createThread.mutate()}>{!user ? "Sign in to post" : createThread.isPending ? "Publishing…" : "Publish post"}</Button></div></div>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0"><div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-2xl font-bold">Course conversations</h2><p className="mt-1 text-sm text-muted-foreground">Exchange ideas, solve problems and learn from other students.</p></div><div className="flex gap-2"><Select value={courseFilter} onValueChange={setCourseFilter}><SelectTrigger className="w-[190px]"><SelectValue placeholder="All courses" /></SelectTrigger><SelectContent><SelectItem value="all">All courses</SelectItem>{courses.map((course) => <SelectItem key={course.id} value={course.id}>{course.title}</SelectItem>)}</SelectContent></Select><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="w-full pl-9 sm:w-48" placeholder="Search posts" value={search} onChange={(event) => setSearch(event.target.value)} /></div></div></div>
          {threadsLoading ? <div className="py-16 text-center text-sm text-muted-foreground">Loading community conversations…</div> : threadsError ? <div className="rounded-xl border border-destructive/30 p-5 text-sm text-muted-foreground">Community discussions could not be loaded. Check the forum table permissions and try again.</div> : <Tabs defaultValue="discussions"><TabsList className="mb-4"><TabsTrigger value="discussions">Discussions <span className="ml-2 text-xs opacity-60">{discussions.length}</span></TabsTrigger><TabsTrigger value="questions">Q&A <span className="ml-2 text-xs opacity-60">{questions.length}</span></TabsTrigger></TabsList><TabsContent value="discussions"><ThreadList items={discussions} /></TabsContent><TabsContent value="questions"><ThreadList items={questions} /></TabsContent></Tabs>}
        </div>

        <aside className="space-y-6"><div className="rounded-2xl border border-white/10 bg-card p-5"><div className="flex items-center gap-2"><Bell className="h-5 w-5 text-primary" /><h2 className="font-semibold">Course updates</h2></div><p className="mt-1 text-xs text-muted-foreground">Recently refreshed courses</p><div className="mt-4 space-y-3">{updatedCourses.map((course) => <Link key={course.id} to={`/course/${course.slug}`} className="group flex items-center gap-3"><div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-secondary">{course.thumbnail_url ? <img src={course.thumbnail_url} alt="" className="h-full w-full object-cover" /> : <GraduationCap className="m-3 h-5 w-5 text-primary" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium group-hover:text-primary">{course.title}</p><p className="text-[11px] text-muted-foreground">Updated {new Date(course.updated_at).toLocaleDateString()}</p></div><ArrowRight className="h-4 w-4 text-muted-foreground" /></Link>)}{!updatedCourses.length && <p className="text-sm text-muted-foreground">Course updates will appear here.</p>}</div></div>

          <div className="rounded-2xl border border-white/10 bg-card p-5"><div className="flex items-center gap-2"><Bell className="h-5 w-5 text-primary" /><h2 className="font-semibold">Course announcements</h2></div><p className="mt-1 text-xs text-muted-foreground">Official updates from the Guidement team</p><div className="mt-4 space-y-4">{announcements.map((item) => <div key={item.id} className="border-b border-white/10 pb-4 last:border-0 last:pb-0"><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{courseName(item.course_id)} · {dateLabel(item.published_at || item.created_at)}</p><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">{item.content}</p></div>)}{!announcements.length && <p className="text-sm text-muted-foreground">No new announcements yet.</p>}</div></div>

          <div className="rounded-2xl border border-white/10 bg-card p-5"><div className="flex items-center gap-2"><Video className="h-5 w-5 text-primary" /><h2 className="font-semibold">Workshops & seminars</h2></div><p className="mt-1 text-xs text-muted-foreground">Upcoming learning sessions</p><div className="mt-4 space-y-4">{workshops.map((item) => <div key={item.id} className="border-b border-white/10 pb-4 last:border-0 last:pb-0"><Badge variant="secondary" className="mb-2">Workshop</Badge><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{courseName(item.course_id)}</p><p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{dateLabel(item.starts_at)}</p>{item.description && <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description}</p>}{item.meeting_url && <a href={item.meeting_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-xs font-medium text-primary hover:underline">Join session <ArrowRight className="ml-1 h-3 w-3" /></a>}</div>)}{events.map((item) => <div key={item.id} className="border-b border-white/10 pb-4 last:border-0 last:pb-0"><Badge variant="outline" className="mb-2">Seminar / Event</Badge><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{courseName(item.course_id)}</p><p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />{dateLabel(item.starts_at)}</p>{item.location && <p className="mt-1 text-xs text-muted-foreground">{item.location}</p>}{item.description && <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description}</p>}{item.event_url && <a href={item.event_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-xs font-medium text-primary hover:underline">Event details <ArrowRight className="ml-1 h-3 w-3" /></a>}</div>)}{!workshops.length && !events.length && <p className="text-sm text-muted-foreground">New workshops and seminars will be listed here when scheduled.</p>}</div></div>
          <div className="rounded-2xl border border-primary/20 bg-primary/10 p-5"><div className="flex items-center gap-2"><GraduationCap className="h-5 w-5 text-primary" /><h3 className="font-semibold">Keep learning together</h3></div><p className="mt-2 text-sm leading-6 text-muted-foreground">Share what you learn, ask thoughtful questions and support fellow learners.</p>{user ? <p className="mt-3 text-xs text-muted-foreground">Signed in as {profile?.full_name || user.email}</p> : <Link to="/auth" className="mt-3 inline-flex text-sm font-medium text-primary hover:underline">Sign in to participate <ArrowRight className="ml-1 h-4 w-4" /></Link>}</div>
        </aside>
      </div>
    </section>
  </main>;
}
