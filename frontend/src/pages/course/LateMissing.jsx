import { useState } from 'react';
import { Link, Navigate, useOutletContext } from 'react-router-dom';
import { Empty, ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';

function Report({ courseId }) {
  const [status, setStatus] = useState('all');
  const base = `/courses/${courseId}`;
  const report = useLoad(() => api.get(`${base}/late-missing`), [base]);
  const items = report.data?.items.filter((item) => status === 'all' || item.status === status);

  return <div className="space-y-4">
    <PageHeader title="Late and missing work" subtitle={report.data ? `${report.data.missing} missing · ${report.data.late} late` : undefined} />
    <label className="block max-w-xs">Show<select className="input" value={status} onChange={(event) => setStatus(event.target.value)}>
      <option value="all">Late and missing</option><option value="missing">Missing only</option><option value="late">Late only</option>
    </select></label>
    <ErrorNote error={report.error} onRetry={report.reload} />
    {report.loading && <Loading />}
    {items?.length === 0 && <Empty>No work matches this view.</Empty>}
    {!!items?.length && <ul className="card divide-y divide-brand-line">
      {items.map((item) => <li key={`${item.assignment_id}/${item.student_id}`} className="px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{item.student_name}</p>
          <span className="badge bg-amber-100 capitalize text-amber-900">{item.status} · {item.days_late} day{item.days_late === 1 ? '' : 's'}</span>
        </div>
        <Link className="link" to={`${base}/assignments/${item.assignment_id}`}>{item.assignment_title}</Link>
        <p className="text-sm text-brand-muted">Due {formatDateTime(item.grant?.until || item.due_at)}
          {item.submitted_at && ` · Submitted ${formatDateTime(item.submitted_at)}`}
        </p>
      </li>)}
    </ul>}
  </div>;
}

export default function LateMissing() {
  const { course, canEdit } = useOutletContext();
  return canEdit ? <Report key={course.id} courseId={course.id} /> : <Navigate to={`/courses/${course.id}`} replace />;
}
