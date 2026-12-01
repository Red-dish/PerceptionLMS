import { useState } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import { ErrorNote, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';

export const studentSections = [
  ['announcements', 'Announcements'], ['modules', 'Modules'], ['assistant', 'Assistant'],
  ['pages', 'Pages'], ['files', 'Files'],
  ['syllabus', 'Syllabus'], ['assignments', 'Assignments'], ['quizzes', 'Quizzes'],
  ['grades', 'Grades'], ['discussions', 'Discussions'],
];

function SettingsForm({ course, reload }) {
  const [form, setForm] = useState(() => ({
    code: course.code, title: course.title, term: course.term,
    description: course.description ?? '', published: course.published ?? true,
    syllabus: course.syllabus ?? '', home_view: course.home_view ?? 'overview',
    home_page_id: course.home_page_id ?? '', hidden_sections: course.hidden_sections ?? [],
  }));
  const [state, setState] = useState({});
  const base = `/courses/${course.id}`;
  const pages = useLoad(() => api.get(`${base}/pages`), [base]);
  const change = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  async function save(event) {
    event.preventDefault();
    setState({ busy: true });
    try {
      await api.put(`${base}/settings`, { ...form, home_page_id: form.home_page_id || null });
      await reload();
      setState({ saved: true });
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <form className="card p-5" onSubmit={save}>
      <fieldset className="space-y-3" disabled={state.busy} onChange={() => setState({})}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Course name<input required maxLength={200} className="input" value={form.title} onChange={change('title')} /></label>
          <label>Code<input required maxLength={20} className="input" value={form.code} onChange={change('code')} /></label>
          <label>Term<input required maxLength={50} className="input" value={form.term} onChange={change('term')} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.published} onChange={(event) => setForm({ ...form, published: event.target.checked })} /> Published for students</label>
        </div>
        <label className="block">Description<textarea className="input" rows={3} maxLength={10000} value={form.description} onChange={change('description')} /></label>
        <label className="block">Syllabus<textarea className="input" rows={6} maxLength={20000} value={form.syllabus} onChange={change('syllabus')} /></label>
        <label className="block">Course home
          <select className="input" value={form.home_view} onChange={change('home_view')}>
            <option value="overview">Overview and syllabus</option><option value="modules">Modules</option><option value="page">Course page</option>
          </select>
        </label>
        {form.home_view === 'page' && <>
          <label className="block">Home page<select required className="input" value={form.home_page_id} onChange={change('home_page_id')}>
            <option value="">Choose a page</option>
            {(pages.data ?? []).map((page) => <option key={page.id} value={page.id}>{page.title}{page.published ? '' : ' (draft)'}</option>)}
          </select></label>
          <ErrorNote error={pages.error} onRetry={pages.reload} />
        </>}
        <fieldset className="space-y-1">
          <legend className="font-semibold">Hide from student navigation</legend>
          {studentSections.map(([path, label]) => <label key={path} className="flex gap-2">
            <input type="checkbox" checked={form.hidden_sections.includes(path)} onChange={(event) => setForm({
              ...form, hidden_sections: event.target.checked ? [...form.hidden_sections, path] : form.hidden_sections.filter((item) => item !== path),
            })} /> {label}
          </label>)}
        </fieldset>
        <ErrorNote error={state.error} />
        {state.saved && <p role="status">Settings saved.</p>}
        <button className="btn-primary">{state.busy ? 'Saving…' : 'Save settings'}</button>
      </fieldset>
    </form>
  );
}

export default function CourseSettings() {
  const { course, canEdit, reload } = useOutletContext();
  if (!canEdit) return <Navigate to={`/courses/${course.id}`} replace />;
  return <div className="space-y-4"><PageHeader title="Course settings" /><SettingsForm key={course.id} course={course} reload={reload} /></div>;
}
