import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { Empty, ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api, openDownload } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';

export default function Pages() {
  const { course, modules, canEdit } = useOutletContext();
  const [params] = useSearchParams();
  const moduleId = params.get('module') ?? '';
  const base = `/courses/${course.id}/pages`;
  const pages = useLoad(() => api.get(base), [base]);
  return (
    <div className="space-y-4">
      <PageHeader title="Pages">
        {canEdit && <Link className="btn-primary" to={`new${moduleId ? `?module=${encodeURIComponent(moduleId)}` : ''}`}>New page</Link>}
      </PageHeader>
      <ErrorNote error={pages.error} onRetry={pages.reload} />
      {pages.loading && <Loading />}
      {pages.data?.length === 0 && <Empty>No pages yet.</Empty>}
      <ul className="divide-y divide-brand-line">
        {pages.data?.map((page) => <li key={page.id} className="py-3">
          <Link className="link font-semibold" to={page.id}>{page.title}</Link>
          <p className="text-sm text-brand-muted">
            {modules.find((module) => module.id === page.module_id)?.title || 'Standalone page'}
            {canEdit && !page.published ? ' · Draft' : ''}
          </p>
        </li>)}
      </ul>
    </div>
  );
}

function PageEditor({ page, base, modules, preset, onSave, onCancel }) {
  const editor = useRef(null);
  const caret = useRef(null);
  const [title, setTitle] = useState(page?.title ?? '');
  const [moduleId, setModuleId] = useState(page?.module_id ?? preset ?? '');
  const [published, setPublished] = useState(page?.published ?? false);
  const [selected, setSelected] = useState(() => page?.files.map((file) => file.id) ?? []);
  const [state, setState] = useState({});
  const files = useLoad(() => api.get(`${base}/files`), [base]);

  useEffect(() => { editor.current.innerHTML = page?.body ?? ''; }, [page]);

  async function save(event) {
    event.preventDefault();
    setState({ busy: true });
    const body = { title: title.trim(), body: editor.current.innerHTML, module_id: moduleId || null, published, file_ids: selected };
    try {
      const saved = page ? await api.patch(`${base}/pages/${page.id}`, body) : await api.post(`${base}/pages`, body);
      await onSave(saved);
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <form className="card p-4" onSubmit={save}>
      <fieldset disabled={state.busy} className="space-y-4">
        <label className="block">Title<input className="input" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <div>
          <p id="page-body-label" className="label">Page content</p>
          <div className="flex flex-wrap gap-1 border border-brand-line p-1" role="group" aria-label="Text formatting">
            {[
              ['Bold', 'bold'], ['Italic', 'italic'], ['Underline', 'underline'],
              ['Heading', 'formatBlock', 'h2'], ['Paragraph', 'formatBlock', 'p'],
              ['Bulleted list', 'insertUnorderedList'], ['Numbered list', 'insertOrderedList'],
            ].map(([label, command, value]) => <button key={label} type="button" className="btn-ghost" onMouseDown={(event) => event.preventDefault()} onClick={() => {
              const needsRestore = document.activeElement !== editor.current;
              editor.current.focus();
              const selection = window.getSelection();
              if (needsRestore && caret.current && editor.current.contains(caret.current.commonAncestorContainer)) {
                selection.removeAllRanges();
                selection.addRange(caret.current);
              }
              document.execCommand(command, false, value);
            }}>{label}</button>)}
          </div>
          <div className="course-page-content min-h-40 border border-brand-line p-3" role="textbox" aria-multiline="true" aria-labelledby="page-body-label" contentEditable={!state.busy} suppressContentEditableWarning ref={editor}
            onBlur={() => {
              const selection = window.getSelection();
              caret.current = selection?.rangeCount && editor.current.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
            }}
            onPaste={(event) => {
              event.preventDefault();
              document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
            }} />
        </div>
        <label className="block">Module
          <select className="input" value={moduleId} onChange={(event) => setModuleId(event.target.value)}>
            <option value="">Standalone page</option>
            {modules.map((module) => <option value={module.id} key={module.id}>{module.title}{module.published ? '' : ' (draft)'}</option>)}
          </select>
        </label>
        <details>
          <summary className="cursor-pointer font-semibold">Linked course files ({selected.length})</summary>
          <ErrorNote error={files.error} onRetry={files.reload} />
          {files.loading && <Loading />}
          {files.data?.length === 0 && <p className="text-sm text-brand-muted">No course files available.</p>}
          <div className="mt-2 max-h-48 space-y-2 overflow-y-auto">
            {files.data?.map((file) => <label key={file.id} className="flex gap-2 text-sm">
              <input type="checkbox" checked={selected.includes(file.id)} disabled={selected.length >= 50 && !selected.includes(file.id)} onChange={(event) => {
                setSelected(event.target.checked ? [...selected, file.id] : selected.filter((id) => id !== file.id));
              }} />
              {file.title} · {file.folder || 'Course root'} · {file.module_title}{file.module_published ? '' : ' (draft)'}
            </label>)}
          </div>
        </details>
        <label className="flex gap-2"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} /> Published</label>
        <ErrorNote error={state.error} />
        <button className="btn-primary" disabled={!title.trim()}>{state.busy ? 'Saving…' : 'Save page'}</button>
        <button type="button" className="btn-ghost ml-2" onClick={onCancel}>Cancel</button>
      </fieldset>
    </form>
  );
}

export function PageDetail() {
  const { pageId } = useParams();
  const { course, modules, canEdit, reload } = useOutletContext();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState({});
  const base = `/courses/${course.id}`;
  const list = `${base}/pages`;
  const page = useLoad(() => pageId ? api.get(`${list}/${pageId}`) : null, [list, pageId]);
  const current = page.data?.id === pageId ? page.data : null;
  const preset = modules.find((item) => item.id === params.get('module'))?.id;

  if (!pageId && !canEdit) return <Navigate to={list} replace />;

  async function remove() {
    if (!window.confirm(`Delete “${current.title}”?`)) return;
    setState({ busy: true });
    try {
      await api.del(`${list}/${pageId}`);
      await reload();
      navigate(list, { replace: true });
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <div className="space-y-4">
      <Link className="link text-sm" to={list}>Back to pages</Link>
      <ErrorNote error={page.error} onRetry={page.reload} />
      <ErrorNote error={state.error} />
      {pageId && page.loading && <Loading />}
      {(!pageId || (current && editing && canEdit)) && <>
        <PageHeader title={current ? 'Edit page' : 'New page'} />
        <PageEditor key={pageId ?? 'new'} page={current} base={base} modules={modules} preset={preset} onCancel={() => current ? setEditing(false) : navigate(list)} onSave={async (saved) => {
          await reload();
          if (current) await page.reload();
          setEditing(false);
          navigate(`${list}/${saved.id}`, { replace: true });
        }} />
      </>}
      {current && !editing && <>
        <PageHeader title={current.title} subtitle={canEdit && !current.published ? 'Draft' : undefined}>
          {canEdit && <div className="flex gap-2">
            <button type="button" className="btn-secondary" disabled={state.busy} onClick={() => setEditing(true)}>Edit page</button>
            <button type="button" className="btn-danger" disabled={state.busy} onClick={remove}>Delete</button>
          </div>}
        </PageHeader>
        {/* The pages API sanitises stored HTML before it can be displayed or edited. */}
        <article className="course-page-content card p-4" dangerouslySetInnerHTML={{ __html: current.body }} />
        {!!current.files.length && <section className="card space-y-2 p-4">
          <h2 className="font-semibold">Linked files</h2>
          <ul>{current.files.map((file) => <li key={file.id}>
            <button type="button" className="link break-all" onClick={() => openDownload(file.download_path).catch((error) => setState({ error }))}>{file.title}</button>
            {!file.visible_to_students && <span className="ml-2 text-sm text-brand-muted">Draft module</span>}
          </li>)}</ul>
        </section>}
      </>}
    </div>
  );
}
