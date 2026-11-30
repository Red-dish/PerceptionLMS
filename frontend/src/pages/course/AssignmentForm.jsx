import { useState } from 'react';
import { ErrorNote, Modal } from '../../components/ui';
import { useLoad } from '../../lib/useLoad';
import { api } from '../../lib/api';
import { fromLocalInput, toLocalInput } from '../../lib/format';

function startingValues(assignment) {
  return {
    title: assignment?.title ?? '',
    instructions: assignment?.instructions ?? '',
    due_at: assignment ? toLocalInput(assignment.due_at) : '',
    weight: assignment?.weight ?? 0,
    max_mark: assignment?.max_mark ?? 100,
    submission_type: assignment?.submission_type ?? 'both',
    published: assignment?.published ?? true,
    module_id: assignment?.module_id ?? '',
    available_from: assignment?.available_from ? toLocalInput(assignment.available_from) : '',
    available_until: assignment?.available_until ? toLocalInput(assignment.available_until) : '',
    late_penalty_percent: assignment?.late_penalty_percent ?? 0,
    rubric_id: assignment?.rubric_id ?? '',
  };
}

// Creates an assignment, or edits one when "assignment" is passed in.
// Mount it only while it is open, so it starts from fresh values each time.
export default function AssignmentForm({ courseId, modules = [], assignment, onClose, onSaved }) {
  const [form, setForm] = useState(() => startingValues(assignment));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  const rubrics = useLoad(() => api.get(`/courses/${courseId}/rubrics`), [courseId]);
  const path = `/courses/${courseId}/assignments`;

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const body = {
      ...form,
      due_at: fromLocalInput(form.due_at),
      available_from: form.available_from ? fromLocalInput(form.available_from) : null,
      available_until: form.available_until ? fromLocalInput(form.available_until) : null,
      module_id: form.module_id || null,
      late_penalty_percent: Number(form.late_penalty_percent),
      weight: Number(form.weight),
      max_mark: Number(form.max_mark),
      rubric_id: form.rubric_id || null,
    };
    try {
      if (assignment) await api.patch(`${path}/${assignment.id}`, body);
      else await api.post(path, body);
      onSaved();
    } catch (problem) {
      setError(problem);
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={assignment ? 'Edit assignment' : 'New assignment'}>
      <form className="space-y-3" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="assignment-title">Title</label>
          <input id="assignment-title" required maxLength={200} className="input" value={form.title} onChange={set('title')} />
        </div>
        <div>
          <label className="label" htmlFor="assignment-instructions">Instructions</label>
          <textarea id="assignment-instructions" rows={4} maxLength={10000} className="input" value={form.instructions} onChange={set('instructions')} />
        </div>
        <div>
          <label className="label" htmlFor="assignment-due">Due</label>
          <input id="assignment-due" type="datetime-local" required className="input" value={form.due_at} onChange={set('due_at')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="assignment-weight">Weight (%)</label>
            <input id="assignment-weight" type="number" min={0} max={100} required className="input" value={form.weight} onChange={set('weight')} />
          </div>
          <div>
            <label className="label" htmlFor="assignment-max">Maximum mark</label>
            <input id="assignment-max" type="number" min={1} max={1000} required className="input" value={form.max_mark} onChange={set('max_mark')} />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Submission type<select className="input" value={form.submission_type} onChange={set('submission_type')}>
            <option value="both">Text or file</option><option value="text">Text</option><option value="file">File</option><option value="none">No online submission</option>
          </select></label>
          <label>Module<select className="input" value={form.module_id} onChange={set('module_id')}>
            <option value="">No module</option>{modules.map((module) => <option key={module.id} value={module.id}>{module.title}</option>)}
          </select></label>
          <label>Available from<input className="input" type="datetime-local" value={form.available_from} onChange={set('available_from')} /></label>
          <label>Available until<input className="input" type="datetime-local" value={form.available_until} onChange={set('available_until')} /></label>
          <label>Daily late penalty (%)<input className="input" type="number" min={0} max={100} value={form.late_penalty_percent} onChange={set('late_penalty_percent')} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.published} onChange={(event) => setForm({ ...form, published: event.target.checked })} /> Published</label>
        </div>
        <label className="block">Rubric
          <select className="input" value={form.rubric_id} onChange={set('rubric_id')} disabled={!rubrics.data}>
            <option value="">No rubric</option>
            {rubrics.data?.map((rubric) => <option value={rubric.id} key={rubric.id}>{rubric.title}</option>)}
          </select>
        </label>
        <ErrorNote error={rubrics.error} onRetry={rubrics.reload} />
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={saving}>{saving ? 'Saving…' : 'Save assignment'}</button>
      </form>
    </Modal>
  );
}
