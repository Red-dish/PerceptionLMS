import { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { Empty, ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';

function TextPost({ onSubmit, topic = false, onCancel }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [state, setState] = useState({});
  async function submit(event) {
    event.preventDefault();
    setState({ busy: true });
    try {
      await onSubmit(topic ? { title: title.trim(), body: body.trim() } : { body: body.trim() });
      setBody('');
      setState({});
    } catch (error) {
      setState({ error });
    }
  }
  return (
    <form className="card p-4" onSubmit={submit}>
      <fieldset className="space-y-3" disabled={state.busy}>
        {topic && <label className="block">Topic title<input required className="input" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></label>}
        <label className="block">{topic ? 'Topic message' : 'Your reply'}<textarea required className="input" rows={4} maxLength={10000} value={body} onChange={(event) => setBody(event.target.value)} /></label>
        <ErrorNote error={state.error} />
        <button className="btn-primary" disabled={!body.trim() || (topic && !title.trim())}>{topic ? 'Post topic' : 'Post reply'}</button>
        {onCancel && <button className="btn-ghost ml-2" type="button" onClick={onCancel}>Cancel</button>}
      </fieldset>
    </form>
  );
}

function Post({ item }) {
  if (item.deleted) return <p className="text-sm italic text-brand-muted">Reply removed</p>;
  return (
    <>
      <p className="text-sm text-brand-muted">{item.author_name} · {formatDateTime(item.created_at)}</p>
      <p className="mt-2 whitespace-pre-wrap break-words">{item.body}</p>
    </>
  );
}

export default function Discussions() {
  const { course } = useOutletContext();
  const path = `/courses/${course.id}/discussions`;
  const topics = useLoad(() => api.get(path), [path]);
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="space-y-4">
      <PageHeader title="Discussions"><button type="button" className="btn-primary" disabled={creating} onClick={() => setCreating(true)}>New topic</button></PageHeader>
      {creating && <TextPost topic onCancel={() => setCreating(false)} onSubmit={async (body) => {
        const topic = await api.post(path, body);
        navigate(`${path}/${topic.id}`);
      }} />}
      <ErrorNote error={topics.error} onRetry={topics.reload} />
      {topics.loading && <Loading />}
      {topics.data?.length === 0 && <Empty>No discussion topics yet.</Empty>}
      <ul className="divide-y divide-brand-line">
        {topics.data?.map((topic) => <li key={topic.id} className="py-3">
          <Link className="link font-semibold" to={topic.id}>{topic.title}</Link>
          <p className="text-sm text-brand-muted">{topic.author_name} · {formatDateTime(topic.created_at)}{topic.locked ? ' · Locked' : ''}</p>
        </li>)}
      </ul>
    </div>
  );
}

function ReplyTree({ parent, childrenByParent, depth, selected, setSelected, locked, canEdit, moderate, save, busy }) {
  const replies = childrenByParent.get(parent);
  if (!replies?.length) return null;
  return (
    <ul className={depth > 0 ? 'space-y-2 border-l border-brand-line pl-2 sm:pl-3' : 'space-y-2'}>
      {replies.map((reply) => <li key={reply.id} className="space-y-2">
        <div className="card p-3">
          <Post item={reply} />
          {!reply.deleted && <div className="mt-2 flex gap-2">
            {!locked && <button type="button" className="btn-ghost" onClick={() => setSelected(reply.id)}>Reply</button>}
            {canEdit && <button type="button" className="btn-danger" disabled={busy} onClick={() => moderate(async () => {
              await api.del(`${save.path}/replies/${reply.id}`);
              if (selected === reply.id) setSelected(null);
            }, 'Remove this reply?')}>Remove</button>}
          </div>}
        </div>
        {!locked && selected === reply.id && <TextPost onCancel={() => setSelected(null)} onSubmit={(body) => save.submit({ ...body, parent_id: reply.id })} />}
        <ReplyTree parent={reply.id} childrenByParent={childrenByParent} depth={Math.min(1, depth + 1)} selected={selected} setSelected={setSelected} locked={locked} canEdit={canEdit} moderate={moderate} save={save} busy={busy} />
      </li>)}
    </ul>
  );
}

export function DiscussionTopic() {
  const { topicId } = useParams();
  const { course, canEdit } = useOutletContext();
  const list = `/courses/${course.id}/discussions`;
  const path = `${list}/${topicId}`;
  const load = useLoad(() => api.get(path), [path]);
  const [selected, setSelected] = useState(null);
  const [state, setState] = useState({});
  const navigate = useNavigate();
  const topic = load.data?.id === topicId ? load.data : null;
  const childrenByParent = new Map();
  for (const reply of topic?.replies ?? []) {
    const parent = reply.parent_id ?? null;
    if (!childrenByParent.has(parent)) childrenByParent.set(parent, []);
    childrenByParent.get(parent).push(reply);
  }

  async function moderate(action, confirmation) {
    if (confirmation && !window.confirm(confirmation)) return;
    setState({ busy: true });
    try {
      await action();
      setState({});
    } catch (error) {
      setState({ error });
    }
  }

  async function reply(body) {
    await api.post(`${path}/replies`, body);
    setSelected(null);
    await load.reload();
  }

  return (
    <div className="space-y-4">
      <Link className="link text-sm" to={list}>Back to discussions</Link>
      <ErrorNote error={load.error} onRetry={load.reload} />
      <ErrorNote error={state.error} />
      {load.loading && <Loading />}
      {topic && <>
        <PageHeader title={topic.title} subtitle={topic.locked ? 'This discussion is locked.' : undefined}>
          {canEdit && <div className="flex gap-2">
            <button type="button" className="btn-secondary" disabled={state.busy} onClick={() => moderate(async () => {
              await api.patch(path, { locked: !topic.locked });
              await load.reload();
            })}>{topic.locked ? 'Unlock topic' : 'Lock topic'}</button>
            <button type="button" className="btn-danger" disabled={state.busy} onClick={() => moderate(async () => {
              await api.del(path);
              navigate(list, { replace: true });
            }, 'Delete this topic and hide its replies?')}>Delete topic</button>
          </div>}
        </PageHeader>
        <div className="card p-4"><Post item={topic} /></div>
        <ReplyTree parent={null} childrenByParent={childrenByParent} depth={0} selected={selected} setSelected={setSelected} locked={topic.locked} canEdit={canEdit}
          moderate={async (action, confirmation) => moderate(async () => { await action(); await load.reload(); }, confirmation)}
          save={{ path, submit: reply }} busy={state.busy} />
        {!topic.locked && !selected && <TextPost onSubmit={reply} />}
      </>}
    </div>
  );
}
