import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Empty, ErrorNote, Loading, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDateTime } from '../lib/format';
import { useLoad } from '../lib/useLoad';

const coursePath = (courseId) => `/inbox/courses/${encodeURIComponent(courseId)}`;
const threadPath = (courseId) => courseId ? coursePath(courseId) : '/inbox/direct';
const threadParams = (courseId, id) => ({ ...(courseId ? { course: courseId } : {}), conversation: id });
const threadLink = (courseId, id) => `/inbox?${new URLSearchParams(threadParams(courseId, id))}`;

function MessageForm({ onSend, disabled, children, label }) {
  const [body, setBody] = useState('');
  const [state, setState] = useState({});
  async function send(event) {
    event.preventDefault();
    setState({ busy: true });
    try {
      await onSend(body.trim());
      setBody('');
      setState({});
    } catch (error) {
      setState({ error });
    }
  }
  return (
    <form className="card p-4" onSubmit={send}>
      <fieldset className="space-y-3" disabled={state.busy}>
        {children}
        <label className="block">Message<textarea className="input" required rows={4} maxLength={10000} value={body} onChange={(event) => setBody(event.target.value)} /></label>
        <ErrorNote error={state.error} />
        <button className="btn-primary" disabled={disabled || !body.trim()}>{state.busy ? 'Sending…' : label}</button>
      </fieldset>
    </form>
  );
}

function Compose({ courses, direct, onSent }) {
  const [courseId, setCourseId] = useState('');
  const [ids, setIds] = useState([]);
  const [search, setSearch] = useState('');
  const scope = direct ? '/inbox/direct' : courseId && coursePath(courseId);
  const members = useLoad(async () => ({
    scope, people: scope ? await api.get(`${scope}/recipients`) : [],
  }), [scope]);
  const people = members.data?.scope === scope ? members.data.people : [];
  let recipientError = members.error;
  if (recipientError?.status === 404) {
    recipientError = direct
      ? 'Direct messaging is unavailable on this server. Contact your LMS support team.'
      : 'You must be enrolled in this course to message its members.';
  }
  const query = search.trim().toLowerCase();
  const visiblePeople = people.filter((person) => !direct || ids.includes(person.id) ||
    person.name.toLowerCase().includes(query) || person.email.toLowerCase().includes(query));

  async function send(body) {
    const thread = await api.post(`${scope}/conversations`, { recipient_ids: ids, body });
    await onSent(thread);
  }

  return (
    <MessageForm onSend={send} label="Send message" disabled={!ids.length || members.loading || !!members.error}>
      <h2 className="font-semibold">New message</h2>
      {!direct && <label className="block">Course
        <select className="input" required value={courseId} onChange={(event) => { setCourseId(event.target.value); setIds([]); }}>
          <option value="">Choose a course</option>
          {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}
        </select>
      </label>}
      <ErrorNote error={recipientError} onRetry={members.reload} />
      {scope && members.loading && <Loading />}
      {scope && !members.loading && !members.error && !people.length && <Empty>{direct ? 'No other active users.' : 'No other active members in this course.'}</Empty>}
      {!!people.length && <fieldset className="space-y-2">
        <legend className="font-semibold">Recipients ({ids.length}/30)</legend>
        {direct && <label className="block">Find users
          <input className="input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>}
        {!visiblePeople.length && <Empty>No matching users.</Empty>}
        <div className="max-h-48 space-y-2 overflow-y-auto">
          {visiblePeople.map((person) => <label key={person.id} className="flex gap-2">
            <input type="checkbox" disabled={ids.length >= 30 && !ids.includes(person.id)} checked={ids.includes(person.id)} onChange={(event) => {
              setIds(event.target.checked ? [...ids, person.id] : ids.filter((id) => id !== person.id));
            }} /> <span>{person.name}{direct && <span className="block text-sm text-brand-muted">{person.email}</span>}</span>
          </label>)}
        </div>
      </fieldset>}
    </MessageForm>
  );
}

function Conversation({ courseId, threadId, reloadInbox }) {
  const { user } = useAuth();
  const path = `${threadPath(courseId)}/conversations/${encodeURIComponent(threadId)}`;
  const thread = useLoad(() => api.get(path), [path]);
  const members = useLoad(() => courseId ? api.get(`${coursePath(courseId)}/recipients`) : [], [courseId]);
  const [readError, setReadError] = useState(null);
  const [readRetry, setReadRetry] = useState(0);
  const last = thread.data?.messages.at(-1)?.id;

  useEffect(() => {
    if (!last) return undefined;
    let active = true;
    api.put(`${path}/read`, { message_id: last }).then(() => {
      if (active) { setReadError(null); reloadInbox(); }
    }).catch((error) => { if (active) setReadError(error); });
    return () => { active = false; };
  }, [path, last, reloadInbox, readRetry]);

  const names = new Map((thread.data?.participants ?? members.data ?? []).map((person) => [person.id, person.name]));
  for (const message of thread.data?.messages ?? []) {
    if (!names.has(message.sender_id)) names.set(message.sender_id, message.sender_name);
  }

  return (
    <section className="min-w-0 space-y-3">
      <ErrorNote error={thread.error} onRetry={thread.reload} />
      <ErrorNote error={readError} onRetry={() => setReadRetry((count) => count + 1)} />
      {thread.loading && <Loading />}
      {thread.data && <>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{thread.data.participant_ids.filter((id) => id !== user.id).map((id) => names.get(id) ?? 'Participant').join(', ')}</h2>
          <button className="btn-ghost" type="button" onClick={thread.reload}>Refresh messages</button>
        </div>
        <ol className="space-y-2">
          {thread.data.messages.map((message) => <li className="card p-3" key={message.id}>
            <p className="text-sm text-brand-muted">{message.sender_id === user.id ? 'You' : message.sender_name} · {formatDateTime(message.created_at)}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{message.body}</p>
          </li>)}
        </ol>
        <MessageForm label="Send reply" onSend={async (body) => {
          await api.post(`${path}/messages`, { body });
          await Promise.all([thread.reload(), reloadInbox()]);
        }} />
      </>}
    </section>
  );
}

export default function Inbox() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const courseId = params.get('course');
  const threadId = params.get('conversation');
  const composing = params.has('compose');
  const courses = useLoad(() => api.get('/courses'), []);
  const inbox = useLoad(() => api.get('/inbox/conversations'), []);
  const courseCodes = new Map(courses.data?.map((course) => [course.id, course.code]));
  return (
    <div className="space-y-4">
      <PageHeader title="Inbox"><Link to="/inbox?compose=1" className="btn-primary">New message</Link></PageHeader>
      <ErrorNote error={inbox.error} onRetry={inbox.reload} />
      <ErrorNote error={courses.error} onRetry={courses.reload} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(220px,1fr)_2fr]">
        <section className="card p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Conversations</h2>
            <button type="button" className="btn-ghost" disabled={inbox.loading} onClick={inbox.reload}>Refresh</button>
          </div>
          {inbox.loading && <Loading />}
          {inbox.data?.conversations.length === 0 && <Empty>No conversations yet.</Empty>}
          <ul className="divide-y divide-brand-line">
            {inbox.data?.conversations.map((thread) => <li key={thread.id}>
              <Link to={threadLink(thread.course_id, thread.id)} aria-current={!composing && thread.id === threadId ? 'page' : undefined} className={`block rounded-lg p-2 hover:bg-brand-paper ${!composing && thread.id === threadId ? 'bg-brand-mint' : ''}`}>
                <span className="block text-sm font-semibold">{thread.course_id ? courseCodes.get(thread.course_id) ?? 'Course' : 'Direct message'}{thread.unread_count > 0 && ` · ${thread.unread_count} unread`}</span>
                <span className="block truncate text-sm">{thread.last_message.sender_name} · {thread.last_message.body}</span>
              </Link>
            </li>)}
          </ul>
        </section>
        {composing ? <Compose direct={user.role === 'admin'} courses={courses.data ?? []} onSent={async (thread) => {
          setParams(threadParams(thread.course_id, thread.id));
          await inbox.reload();
        }} /> : threadId ? <Conversation key={`${courseId}/${threadId}`} courseId={courseId} threadId={threadId} reloadInbox={inbox.reload} /> :
          <Empty>Choose a conversation or start a new message.</Empty>}
      </div>
    </div>
  );
}
