import { useState } from 'react';
import { Link, Navigate, useOutletContext } from 'react-router-dom';
import { Pin, Plus, Trash2 } from 'lucide-react';
import { Empty, ErrorNote, Loading, Modal, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatDateTime, fromLocalInput, toLocalInput } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';

const emptyPost = { title: '', body: '', pinned: false, publish_at: '' };

function AnnouncementEditor({ courseId, announcement, onClose, onPosted }) {
  const [form, setForm] = useState(() => announcement ? {
    title: announcement.title,
    body: announcement.body,
    pinned: announcement.pinned,
    publish_at: announcement.publish_at ? toLocalInput(announcement.publish_at) : '',
  } : emptyPost);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const path = `/courses/${courseId}/announcements`;
      const body = { ...form, publish_at: form.publish_at ? fromLocalInput(form.publish_at) : null };
      if (announcement) await api.patch(`${path}/${announcement.id}`, body);
      else await api.post(path, body);
      onPosted();
    } catch (problem) {
      setError(problem);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={announcement ? "Edit announcement" : "New announcement"}>
      <form className="space-y-3" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="announcement-title">Title</label>
          <input
            id="announcement-title"
            required
            maxLength={200}
            className="input"
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
          />
        </div>
        <div>
          <label className="label" htmlFor="announcement-body">Message</label>
          <textarea
            id="announcement-body"
            required
            rows={5}
            maxLength={10000}
            className="input"
            value={form.body}
            onChange={(event) => setForm({ ...form, body: event.target.value })}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.pinned}
            onChange={(event) => setForm({ ...form, pinned: event.target.checked })}
          />
          Pin to the top
        </label>
        <label className="block">Schedule publication (optional)<input type="datetime-local" className="input" value={form.publish_at} onChange={(event) => setForm({ ...form, publish_at: event.target.value })} /></label>
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={saving}>{saving ? 'Saving…' : announcement ? 'Save changes' : form.publish_at ? 'Schedule announcement' : 'Post announcement'}</button>
      </form>
    </Modal>
  );
}

function Syllabus({ course }) {
  const path = `/courses/${course.id}/assignments`;
  const work = useLoad(() => api.get(path), [path]);
  return (
    <section className="card mb-5 space-y-3 p-4" aria-label="Course syllabus">
      <h2 className="font-semibold">Syllabus</h2>
      {course.syllabus ? <p className="whitespace-pre-wrap break-words">{course.syllabus}</p> : <Empty>No syllabus has been added.</Empty>}
      <h3 className="font-semibold">Coursework due dates</h3>
      <ErrorNote error={work.error} onRetry={work.reload} />
      {work.loading && <Loading />}
      {work.data?.length === 0 && <Empty>No coursework yet.</Empty>}
      <ul className="divide-y divide-brand-line">
        {work.data?.map((item) => <li className="flex flex-wrap justify-between gap-2 py-2" key={item.id}>
          <Link className="link" to={`${path}/${item.id}`}>{item.title}{item.published ? '' : ' (draft)'}</Link>
          <span className="text-sm text-brand-muted">{formatDateTime(item.due_at)}</span>
        </li>)}
      </ul>
    </section>
  );
}

export default function CourseHome({ syllabusOnly = false, announcementsOnly = false }) {
  const { course } = useOutletContext();
  const base = `/courses/${course.id}`;
  const pageId = !syllabusOnly && !announcementsOnly && course.home_view === 'page' ? course.home_page_id : null;
  const page = useLoad(() => pageId ? api.get(`${base}/pages/${pageId}`) : null, [base, pageId]);

  if (!syllabusOnly && !announcementsOnly && course.home_view === 'modules') return <Navigate to={`${base}/modules`} replace />;
  if (pageId && page.data?.id === pageId) return <Navigate to={`${base}/pages/${pageId}`} replace />;
  if (pageId && page.loading) return <Loading />;
  if (syllabusOnly) return <><PageHeader title={course.title} subtitle={course.code} /><Syllabus course={course} /></>;
  return <CourseOverview announcementsOnly={announcementsOnly} />;
}

function CourseOverview({ announcementsOnly }) {
  const { course, canEdit } = useOutletContext();
  const [editor, setEditor] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const path = `/courses/${course.id}/announcements`;
  const { data: announcements, error, loading, reload } = useLoad(() => api.get(path), [path]);

  const remove = async (announcement) => {
    if (!window.confirm(`Delete "${announcement.title}"?`)) return;
    setDeleteError(null);
    try {
      await api.del(`${path}/${announcement.id}`);
      reload();
    } catch (problem) {
      setDeleteError(problem);
    }
  };

  return (
    <div>
      <PageHeader title={announcementsOnly ? "Course announcements" : course.title} subtitle={`${course.code} · ${course.term}`}>
        {canEdit && (
          <button type="button" className="btn-primary" onClick={() => setEditor({})}>
            <Plus size={16} aria-hidden="true" />
            Announcement
          </button>
        )}
      </PageHeader>

      {!announcementsOnly && course.description && <p className="mb-4 whitespace-pre-wrap break-words">{course.description}</p>}
      {!announcementsOnly && <><Syllabus course={course} /><h2 className="text-lg font-semibold mb-3">Announcements</h2></>}
      {loading && !announcements && <Loading />}
      <ErrorNote error={error} onRetry={reload} />
      <div className="mb-3"><ErrorNote error={deleteError} /></div>
      {announcements?.length === 0 && <Empty>No announcements yet.</Empty>}

      <div className="space-y-3">
        {announcements?.map((announcement) => (
          <article key={announcement.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-semibold flex items-center gap-2">
                  {announcement.pinned && <Pin size={14} className="text-blue-600 shrink-0" aria-label="Pinned" />}
                  {announcement.title}
                </h3>
                <div className="text-xs text-slate-500">
                  {announcement.author_name} · {formatDate(announcement.created_at)}
                </div>
              </div>
              {canEdit && <div className="flex items-center gap-2">
                <button type="button" className="btn-ghost" onClick={() => setEditor({ announcement })}>Edit</button>
                <button
                  type="button"
                  aria-label={`Delete ${announcement.title}`}
                  className="text-slate-400 hover:text-red-600"
                  onClick={() => remove(announcement)}
                >
                  <Trash2 size={16} />
                </button>
              </div>}
            </div>
            <p className="text-sm text-slate-700 mt-2 whitespace-pre-wrap">{announcement.body}</p>
          </article>
        ))}
      </div>

      {canEdit && editor && (
        <AnnouncementEditor
          courseId={course.id}
          announcement={editor.announcement}
          onClose={() => setEditor(null)}
          onPosted={() => {
            setEditor(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
