import { useState } from 'react';
import { Empty, ErrorNote, Loading } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDateTime, fromLocalInput, toLocalInput } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';

function StatusReport({ path }) {
  const report = useLoad(() => api.get(`${path}/submission-status`), [path]);
  const [filter, setFilter] = useState('issues');
  const [editing, setEditing] = useState(null);
  const [state, setState] = useState({});
  const rows = (report.data ?? []).filter((row) => filter === 'all' || row.late || row.status === 'missing' || row.grant);

  async function change(action) {
    setState({ busy: true });
    try {
      await action();
      await report.reload();
      setEditing(null);
      setState({ saved: true });
    } catch (error) {
      setState({ error });
    }
  }

  function save(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    change(() => api.put(`${path}/submissions/${editing.student_id}/resubmission`, {
      until: data.get('until') ? fromLocalInput(data.get('until')) : null,
      note: data.get('note').trim(),
    }));
  }

  return (
    <div className="mt-3 space-y-3">
      <ErrorNote error={report.error} onRetry={report.reload} />
      <ErrorNote error={state.error} />
      {state.saved && <p role="status">Submission access updated.</p>}
      {report.loading && <Loading />}
      {report.data && <>
        <label className="block max-w-xs">Show<select className="input" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="issues">Late, missing, or granted access</option><option value="all">All students</option>
        </select></label>
        {!rows.length && <Empty>No students match this view.</Empty>}
        <ul className="divide-y divide-brand-line">
          {rows.map((row) => <li key={row.student_id} className="py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-semibold">{row.student_name}</p>
                <p className="text-sm capitalize text-brand-muted">{row.status.replaceAll('_', ' ')}{row.late ? ' · Late' : ''}</p>
                {row.grant && <p className="text-sm">{row.grant.until ? `Extension until ${formatDateTime(row.grant.until)}` : 'Resubmission allowed'}{row.grant.note ? ` · ${row.grant.note}` : ''}</p>}
              </div>
              <div className="flex gap-2">
                <button className="btn-secondary" type="button" disabled={state.busy} onClick={() => setEditing(row)}>{row.grant ? 'Edit access' : 'Allow resubmission'}</button>
                {row.grant && <button className="btn-ghost" type="button" disabled={state.busy} onClick={() => {
                  if (window.confirm(`Revoke submission access for ${row.student_name}?`)) {
                    change(() => api.del(`${path}/submissions/${row.student_id}/resubmission`));
                  }
                }}>Revoke</button>}
              </div>
            </div>
            {editing?.student_id === row.student_id && <form className="mt-3 space-y-2" onSubmit={save}>
              <fieldset className="space-y-2" disabled={state.busy}>
                <label className="block">Extension deadline (optional)<input className="input" type="datetime-local" name="until" defaultValue={row.grant?.until ? toLocalInput(row.grant.until) : ''} /></label>
                <label className="block">Note<textarea className="input" name="note" maxLength={1000} defaultValue={row.grant?.note ?? ''} /></label>
                <button className="btn-primary">Save access</button>
                <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
              </fieldset>
            </form>}
          </li>)}
        </ul>
      </>}
    </div>
  );
}

export default function SubmissionStatus({ path }) {
  const [opened, setOpened] = useState(false);
  return <details className="card p-4" onToggle={(event) => setOpened(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Late and missing work, extensions, and resubmissions</summary>
    {opened && <StatusReport key={path} path={path} />}
  </details>;
}
