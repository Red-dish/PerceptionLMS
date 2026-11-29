import { useState } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import { Empty, ErrorNote, Loading, Modal, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';

// Lecturer view (v3 Feature B): each student's at-risk indicator from the saved ML model,
// with the exact inputs sent to it. A learning-support prompt, never an automatic action.

const featureLabels = {
  attendance_pct: 'Attendance (%)',
  quiz_average: 'Quiz average (%)',
  missed_assignments: 'Missed work',
  weekly_logins: 'Weekly logins',
};

function Indicator({ row }) {
  if (row.probability == null) return <span className="badge bg-slate-200 text-slate-700">Not enough data</span>;
  return row.flagged
    ? <span className="badge bg-amber-100 text-amber-900">Review recommended</span>
    : <span className="badge bg-emerald-50 text-emerald-800">Not flagged</span>;
}

function ActivityForm({ courseId, row, onSaved }) {
  const [form, setForm] = useState({
    attendance_pct: row.activity?.attendance_pct ?? '',
    missed_assignments: row.activity?.missed_assignments ?? '',
    weekly_logins: row.activity?.weekly_logins ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.put(`/courses/${courseId}/activity/${row.student_id}`, {
        attendance_pct: Number(form.attendance_pct),
        missed_assignments: Number(form.missed_assignments),
        weekly_logins: Number(form.weekly_logins),
      });
      await onSaved();
    } catch (failure) {
      setError(failure);
    } finally {
      setSaving(false);
    }
  }

  const field = (name, max) => (
    <div>
      <label className="label" htmlFor={`activity-${name}`}>{featureLabels[name]}</label>
      <input id={`activity-${name}`} className="input" type="number" min="0" max={max} required value={form[name]}
        disabled={saving} onChange={(event) => setForm((old) => ({ ...old, [name]: event.target.value }))} />
    </div>
  );

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {field('attendance_pct', 100)}
        {field('missed_assignments', 50)}
        {field('weekly_logins', 100)}
      </div>
      <ErrorNote error={error} />
      <button className="btn-secondary" disabled={saving}>{saving ? 'Saving…' : 'Save activity and re-score'}</button>
    </form>
  );
}

function StudentDetail({ courseId, row, onClose, onSaved }) {
  const [showRaw, setShowRaw] = useState(false);
  return (
    <Modal open onClose={onClose} title={row.name}>
      <div className="max-h-[70vh] space-y-4 overflow-y-auto text-sm">
        <div className="flex items-center gap-2"><Indicator row={row} />
          {row.probability != null && <span className="text-brand-muted">model probability {Math.round(row.probability * 100)}%</span>}
        </div>
        <p className="rounded-lg bg-amber-50 p-3 text-amber-900">{row.disclaimer}</p>

        <section>
          <h3 className="font-semibold">Inputs sent to the model</h3>
          {row.inputs ? (
            <table className="mt-2 w-full text-left">
              <thead className="text-xs text-brand-muted"><tr><th className="py-1">Input</th><th>Value</th><th>At-risk avg.</th><th>Not-at-risk avg.</th></tr></thead>
              <tbody>
                {row.reasons.map((reason) => (
                  <tr key={reason.feature} className="border-t border-slate-200">
                    <td className="py-1">{featureLabels[reason.feature]}</td>
                    <td className={reason.closer_to === 'at risk' ? 'font-semibold text-amber-800' : ''}>{reason.value}</td>
                    <td>{reason.at_risk_average}</td>
                    <td>{reason.not_at_risk_average}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="mt-1 text-brand-muted">Missing: {row.missing.join(', ')}. Add them to score this student.</p>}
          <p className="mt-2 text-xs text-brand-muted">
            Quiz average comes from the MAI600 quizzes in the gradebook ({row.quizzes.map((q) => `${q.quiz} ${q.percent}%`).join(', ') || 'none marked'}).
            Attendance, missed work and weekly logins come from the activity record below. Highlighted values are closer to the at-risk average in the training data.
          </p>
        </section>

        <section>
          <h3 className="mb-2 font-semibold">Activity record</h3>
          <ActivityForm courseId={courseId} row={row} onSaved={onSaved} />
        </section>

        <section>
          <p className="text-xs text-brand-muted">Model: {row.model.name} {row.model.version}, threshold {row.model.threshold}.</p>
          <button type="button" className="link text-xs" onClick={() => setShowRaw(!showRaw)}>{showRaw ? 'Hide' : 'Show'} raw API response</button>
          {showRaw && <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{JSON.stringify(row, null, 2)}</pre>}
        </section>
      </div>
    </Modal>
  );
}

function SupportTable({ course }) {
  const base = `/courses/${course.id}`;
  const { data, error, loading, reload } = useLoad(() => api.get(`${base}/risk`), [base]);
  const [openId, setOpenId] = useState(null);
  const open = data?.students.find((row) => row.student_id === openId);
  const model = data?.model;

  return (
    <div className="space-y-4">
      <PageHeader title="Student support" subtitle="Indicators from the trained at-risk model, to help you decide who to check in with." />
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Learning-support flag, not proof a student will fail. Nothing here is shown to students, and no one is notified or penalised automatically.
      </p>
      {error && <ErrorNote error={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (data.students.length === 0 ? <Empty>No students are enrolled yet.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">{course.code} student support indicators</caption>
            <thead className="bg-slate-100">
              <tr>
                <th scope="col" className="p-3">Student</th>
                <th scope="col" className="p-3">Indicator</th>
                <th scope="col" className="p-3">Attendance</th>
                <th scope="col" className="p-3">Quizzes</th>
                <th scope="col" className="p-3">Missed work</th>
                <th scope="col" className="p-3">Weekly logins</th>
                <th scope="col" className="p-3"><span className="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody>
              {data.students.map((row) => (
                <tr key={row.student_id} className="border-t border-slate-200">
                  <th scope="row" className="p-3">{row.name}<span className="block text-xs font-normal">{row.email}</span></th>
                  <td className="p-3"><Indicator row={row} /></td>
                  <td className="p-3">{row.activity ? `${row.activity.attendance_pct}%` : '—'}</td>
                  <td className="p-3 whitespace-nowrap">{row.quizzes.length ? row.quizzes.map((q) => q.percent).join(' / ') : '—'}</td>
                  <td className="p-3">{row.activity?.missed_assignments ?? '—'}</td>
                  <td className="p-3">{row.activity?.weekly_logins ?? '—'}</td>
                  <td className="p-3"><button type="button" className="link" onClick={() => setOpenId(row.student_id)}>Details</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {model && (
        <details className="card p-4 text-sm">
          <summary className="cursor-pointer font-semibold">About the model and its limits</summary>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-brand-muted">
            <li>{model.model_name} {model.model_version}, trained on {model.dataset.rows} fictional student records ({model.dataset.file}). Chosen because: {model.choice_reason}</li>
            <li>On {Object.values(model.test.confusion_matrix.rows_true_cols_predicted).flat().reduce((a, b) => a + b, 0)} held-out test students: accuracy {Math.round(model.test.accuracy * 100)}%, at-risk recall {Math.round(model.test.recall_at_risk * 100)}%, precision {Math.round(model.test.precision_at_risk * 100)}%. It misses about {100 - Math.round(model.test.recall_at_risk * 100)}% of at-risk students (false negatives).</li>
            <li>It sees only four inputs: attendance, quiz average, missed work and weekly logins. A student who attends and logs in but is struggling can show "Not flagged".</li>
            <li>"Days since last login" was in the training data but isn't tracked for this class, so the model doesn't use it.</li>
            <li>Use it as a prompt for a conversation: check the student's work and circumstances before acting.</li>
          </ul>
        </details>
      )}
      {open && <StudentDetail courseId={course.id} row={open} onClose={() => setOpenId(null)} onSaved={reload} />}
    </div>
  );
}

export default function StudentSupport() {
  const { course, canEdit } = useOutletContext();
  return canEdit ? <SupportTable key={course.id} course={course} /> : <Navigate to=".." replace />;
}
