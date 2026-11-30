import { useState } from 'react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { notificationsUpdated } from './Notifications';
import { ErrorNote, Loading, PageHeader } from '../components/ui';

const preferences = { grades: 'Grades', announcements: 'Announcements', messages: 'Messages', due_dates: 'Due date reminders' };

function Preferences({ initial }) {
  const [values, setValues] = useState(initial);
  const [state, setState] = useState({});
  async function save(event) {
    event.preventDefault();
    setState({ busy: true });
    try {
      await api.put('/me/notification-preferences', values);
      window.dispatchEvent(new Event(notificationsUpdated));
      setState({ saved: true });
    } catch (error) {
      setState({ error });
    }
  }
  return (
    <form className="card max-w-xl space-y-3 p-5" onSubmit={save}>
      <h2 className="font-semibold">Notification preferences</h2>
      {Object.entries(preferences).map(([key, label]) => (
        <label key={key} className="flex gap-2">
          <input type="checkbox" checked={values[key]} disabled={state.busy} onChange={(event) => {
            setValues({ ...values, [key]: event.target.checked });
            setState({});
          }} /> {label}
        </label>
      ))}
      <ErrorNote error={state.error} />
      {state.saved && <p role="status">Preferences saved.</p>}
      <button className="btn-primary" disabled={state.busy}>Save preferences</button>
    </form>
  );
}

export default function Profile() {
  const { user, saveProfile } = useAuth();
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatar_url ?? '');
  const [state, setState] = useState({});
  const settings = useLoad(() => api.get('/me/notification-preferences'), []);
  async function save(event) {
    event.preventDefault();
    setState({ busy: true });
    try {
      await saveProfile({ name, avatar_url: avatar.trim() || null });
      setState({ saved: true });
    } catch (error) {
      setState({ error });
    }
  }
  return (
    <div className="space-y-4">
      <PageHeader title="Profile and settings" />
      <form className="card max-w-xl space-y-3 p-5" onSubmit={save}>
        <p className="text-sm text-brand-muted">{user.email}</p>
        <fieldset disabled={state.busy} className="space-y-3" onChange={() => setState({})}>
          <label className="block">Display name<input className="input" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="block">Avatar image URL<input className="input" type="url" value={avatar} onChange={(event) => setAvatar(event.target.value)} /></label>
          {(user.google_name || user.google_avatar_url) && <button type="button" className="btn-secondary" onClick={() => {
            setName(user.google_name || user.name);
            setAvatar(user.google_avatar_url || '');
            setState({});
          }}>Use Google profile</button>}
          <button className="btn-primary ml-2">Save profile</button>
        </fieldset>
        <ErrorNote error={state.error} />
        {state.saved && <p role="status">Profile saved.</p>}
      </form>
      <ErrorNote error={settings.error} onRetry={settings.reload} />
      {settings.loading && <Loading />}
      {settings.data && <Preferences initial={settings.data} />}
    </div>
  );
}
