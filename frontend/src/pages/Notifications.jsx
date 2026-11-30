import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, ErrorNote, Loading, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useLoad } from '../lib/useLoad';

export const notificationsUpdated = 'perception:notifications-updated';

export default function Notifications() {
  const load = useLoad(() => api.get('/me/notifications'), []);
  const [state, setState] = useState({});

  async function markRead(id) {
    setState({ active: id });
    try {
      await api.put(`/me/notifications/${id}/read`);
      await load.reload();
      window.dispatchEvent(new Event(notificationsUpdated));
      setState({});
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Notifications" subtitle={load.data ? `${load.data.unread_count} unread` : undefined}>
        <Link className="btn-secondary" to="/profile">Notification preferences</Link>
        <button type="button" className="btn-ghost" onClick={load.reload}>Refresh</button>
      </PageHeader>
      <ErrorNote error={load.error} onRetry={load.reload} />
      <ErrorNote error={state.error} />
      {load.loading && <Loading />}
      {load.data?.notifications.length === 0 && <Empty>No notifications yet.</Empty>}
      <ul className="divide-y divide-brand-line">
        {load.data?.notifications.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-2 py-3">
          <div className="min-w-0">
            <Link className={`link break-words ${item.read ? '' : 'font-bold'}`} to={item.path}>{item.title}</Link>
            <p className="text-sm text-brand-muted">{formatDateTime(item.created_at)} · {item.read ? 'Read' : 'Unread'}</p>
          </div>
          {!item.read && <button type="button" className="btn-ghost" disabled={!!state.active} onClick={() => markRead(item.id)}>Mark as read</button>}
        </li>)}
      </ul>
    </div>
  );
}
