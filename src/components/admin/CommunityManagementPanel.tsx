import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bell, CalendarDays, MessagesSquare, Plus, Trash2, Pencil, Pin, Lock, Unlock } from "lucide-react";
import { toast } from "sonner";

type Course = { id: string; title: string };
type ContentKind = "announcements" | "workshops" | "events";
type ContentRow = { id: string; course_id: string; title: string; description?: string | null; content?: string | null; starts_at?: string | null; ends_at?: string | null; host_name?: string | null; meeting_url?: string | null; event_url?: string | null; location?: string | null; status?: string; is_active?: boolean; is_published?: boolean; published_at?: string | null; is_pinned?: boolean; is_locked?: boolean; created_at: string };
type Thread = { id: string; course_id: string; title: string; body: string | null; is_pinned: boolean; is_locked: boolean; created_at: string };

const blank = { id: "", course_id: "", title: "", description: "", starts_at: "", ends_at: "", host_name: "", url: "", location: "", is_active: true, is_published: true };
const toInput = (value?: string | null) => value ? new Date(value).toISOString().slice(0, 16) : "";
const toIso = (value: string) => value ? new Date(value).toISOString() : null;

export default function CommunityManagementPanel() {
  const qc = useQueryClient();
  const [kind, setKind] = useState<ContentKind>("announcements");
  const [form, setForm] = useState(blank);
  const [courseFilter, setCourseFilter] = useState("all");

  const { data: courses = [] } = useQuery({
    queryKey: ["community-admin-courses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("id,title").order("title");
      if (error) throw error;
      return (data || []) as Course[];
    },
  });
  useEffect(() => { if (!form.course_id && courses[0]) setForm((f) => ({ ...f, course_id: courses[0].id })); }, [courses, form.course_id]);

  const table = kind === "announcements" ? "course_announcements" : kind === "workshops" ? "course_workshops" : "course_events";
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["community-admin-content", kind],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from(table).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as ContentRow[];
    },
  });
  const { data: threads = [] } = useQuery({
    queryKey: ["community-admin-forum", courseFilter],
    queryFn: async () => {
      let q = (supabase as any).from("forum_threads").select("*").order("created_at", { ascending: false });
      if (courseFilter !== "all") q = q.eq("course_id", courseFilter);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as Thread[];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!form.course_id) throw new Error("Select a course.");
      if (!form.title.trim()) throw new Error("Title is required.");
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      const common: Record<string, unknown> = { course_id: form.course_id, title: form.title.trim(), description: form.description.trim() || null, updated_at: new Date().toISOString(), created_by: authData.user?.id || null };
      let payload: Record<string, unknown>;
      if (kind === "announcements") payload = { course_id: form.course_id, title: form.title.trim(), content: form.description.trim(), created_by: authData.user?.id || null, is_published: form.is_published, published_at: form.is_published ? new Date().toISOString() : null, updated_at: new Date().toISOString() };
      else if (kind === "workshops") payload = { ...common, starts_at: toIso(form.starts_at), ends_at: toIso(form.ends_at), host_name: form.host_name || null, meeting_url: form.url || null, status: form.is_active ? "scheduled" : "cancelled", is_active: form.is_active };
      else payload = { ...common, starts_at: toIso(form.starts_at), ends_at: toIso(form.ends_at), location: form.location || null, event_url: form.url || null, is_active: form.is_active };
      if (form.id) delete payload.created_by;
      const result = form.id ? await (supabase as any).from(table).update(payload).eq("id", form.id) : await (supabase as any).from(table).insert(payload);
      if (result.error) throw result.error;
    },
    onSuccess: () => { toast.success(form.id ? "Content updated" : "Content published"); setForm({ ...blank, course_id: form.course_id }); qc.invalidateQueries({ queryKey: ["community-admin-content"] }); qc.invalidateQueries({ queryKey: ["community-page-announcements"] }); qc.invalidateQueries({ queryKey: ["community-page-workshops"] }); qc.invalidateQueries({ queryKey: ["community-page-events"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await (supabase as any).from(table).delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Content deleted"); qc.invalidateQueries({ queryKey: ["community-admin-content"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const moderate = useMutation({
    mutationFn: async ({ thread, field }: { thread: Thread; field: "is_pinned" | "is_locked" }) => {
      const { error } = await (supabase as any).from("forum_threads").update({ [field]: !thread[field] }).eq("id", thread.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["community-admin-forum"] }),
    onError: (e: Error) => toast.error(e.message),
  });
  const deleteThread = useMutation({
    mutationFn: async (id: string) => { const { error } = await (supabase as any).from("forum_threads").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Discussion removed"); qc.invalidateQueries({ queryKey: ["community-admin-forum"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const edit = (row: ContentRow) => setForm({ id: row.id, course_id: row.course_id, title: row.title, description: String(row.content || row.description || ""), starts_at: toInput(row.starts_at), ends_at: toInput(row.ends_at), host_name: row.host_name || "", url: String(row.meeting_url || row.event_url || ""), location: row.location || "", is_active: row.is_active !== false, is_published: row.is_published !== false });
  const courseName = (id: string) => courses.find((c) => c.id === id)?.title || "Course";
  const label = useMemo(() => kind === "announcements" ? "Announcement" : kind === "workshops" ? "Workshop" : "Seminar / event", [kind]);
  const changeKind = (value: string) => { setKind(value as ContentKind); setForm({ ...blank, course_id: form.course_id }); };

  return <div className="space-y-6">
    <Card className="border-0">
      <CardHeader><CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5 text-primary" /> Publish course information</CardTitle><p className="text-sm text-muted-foreground">Only Admin and Super Admin can publish official course announcements, workshops and seminars.</p></CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={kind} onValueChange={changeKind}>
          <TabsList className="grid h-auto w-full grid-cols-3"><TabsTrigger value="announcements">Announcements</TabsTrigger><TabsTrigger value="workshops">Workshops</TabsTrigger><TabsTrigger value="events">Seminars & Events</TabsTrigger></TabsList>
          <TabsContent value={kind} className="space-y-3 pt-4">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="space-y-1 text-sm"><span>Course</span><select className="h-10 w-full rounded-md border border-input bg-background px-3" value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })}><option value="">Select course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
              <label className="space-y-1 text-sm"><span>Title</span><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={`${label} title`} /></label>
            </div>
            <label className="block space-y-1 text-sm"><span>Description / announcement content</span><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} placeholder="Write the details for students..." /></label>
            {kind !== "announcements" && <div className="grid gap-3 md:grid-cols-2">
              <label className="space-y-1 text-sm"><span>Starts at</span><Input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} /></label>
              <label className="space-y-1 text-sm"><span>Ends at</span><Input type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></label>
              {kind === "workshops" && <label className="space-y-1 text-sm"><span>Host / speaker</span><Input value={form.host_name} onChange={(e) => setForm({ ...form, host_name: e.target.value })} placeholder="Host name" /></label>}
              {kind === "events" && <label className="space-y-1 text-sm"><span>Location</span><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Venue or online" /></label>}
              <label className="space-y-1 text-sm md:col-span-2"><span>{kind === "workshops" ? "Meeting / registration URL" : "Event / registration URL"}</span><Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://..." /></label>
            </div>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {kind === "announcements" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} /> Publish immediately</label> : <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active / visible to students</label>}
              <div className="flex gap-2">{form.id && <Button variant="outline" onClick={() => setForm({ ...blank, course_id: form.course_id })}>Cancel edit</Button>}<Button disabled={save.isPending || !form.course_id || !form.title.trim()} onClick={() => save.mutate()}><Plus className="mr-2 h-4 w-4" />{save.isPending ? "Saving..." : form.id ? "Save changes" : `Save ${label}`}</Button></div>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>

    <Card className="border-0"><CardHeader><CardTitle className="flex items-center gap-2">{kind === "announcements" ? <Bell className="h-5 w-5" /> : <CalendarDays className="h-5 w-5" />} Existing {kind === "announcements" ? "announcements" : kind === "workshops" ? "workshops" : "seminars and events"}</CardTitle></CardHeader><CardContent className="space-y-3">{isLoading ? <p className="py-6 text-center text-sm text-muted-foreground">Loading...</p> : rows.length ? rows.map((row) => <div key={row.id} className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{row.title}</p><Badge variant={row.is_active === false || row.is_published === false ? "outline" : "secondary"}>{row.is_active === false || row.is_published === false ? "Draft / inactive" : "Published"}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{courseName(row.course_id)}{row.starts_at ? ` · ${new Date(row.starts_at).toLocaleString()}` : ""}</p><p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{row.content || row.description}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => edit(row)}><Pencil className="mr-1 h-3.5 w-3.5" /> Edit</Button><Button size="sm" variant="destructive" onClick={() => remove.mutate(row.id)}><Trash2 className="mr-1 h-3.5 w-3.5" /> Delete</Button></div></div>) : <p className="py-6 text-center text-sm text-muted-foreground">No content yet. Create the first {label.toLowerCase()} above.</p>}</CardContent></Card>

    <Card className="border-0"><CardHeader><CardTitle className="flex items-center gap-2"><MessagesSquare className="h-5 w-5" /> Student Q&A and discussion moderation</CardTitle><p className="text-sm text-muted-foreground">Students can ask and answer questions. Admins can pin, lock or remove inappropriate threads.</p></CardHeader><CardContent className="space-y-3"><select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}><option value="all">All courses</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>{threads.length ? threads.map((thread) => <div key={thread.id} className="rounded-xl border p-3"><div className="flex flex-wrap items-center gap-2"><p className="flex-1 font-medium">{thread.title}</p><span className="text-xs text-muted-foreground">{courseName(thread.course_id)}</span>{thread.is_pinned && <Badge>Pinned</Badge>}{thread.is_locked && <Badge variant="outline">Locked</Badge>}</div>{thread.body && <p className="mt-1 text-sm text-muted-foreground">{thread.body}</p>}<div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => moderate.mutate({ thread, field: "is_pinned" })}><Pin className="mr-1 h-3.5 w-3.5" />{thread.is_pinned ? "Unpin" : "Pin"}</Button><Button size="sm" variant="outline" onClick={() => moderate.mutate({ thread, field: "is_locked" })}>{thread.is_locked ? <Unlock className="mr-1 h-3.5 w-3.5" /> : <Lock className="mr-1 h-3.5 w-3.5" />}{thread.is_locked ? "Unlock" : "Lock"}</Button><Button size="sm" variant="destructive" onClick={() => deleteThread.mutate(thread.id)}><Trash2 className="mr-1 h-3.5 w-3.5" />Delete</Button></div></div>) : <p className="py-6 text-center text-sm text-muted-foreground">No student discussions yet.</p>}</CardContent></Card>
  </div>;
}
