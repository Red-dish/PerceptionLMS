import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { Empty, ErrorNote, Modal, PageHeader } from '../../components/ui';
import { api, fileProblem, MAX_UPLOAD_MB, openDownload, uploadFile } from '../../lib/api';

function NewModule({ courseId, open, onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [published, setPublished] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.post(`/courses/${courseId}/modules`, { title, published });
      setTitle('');
      setPublished(false);
      onCreated();
    } catch (problem) {
      setError(problem);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New module">
      <form className="space-y-3" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="module-title">Title</label>
          <input id="module-title" required maxLength={200} className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} />
          Publish now, so students can see it
        </label>
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={saving}>{saving ? 'Creating…' : 'Create module'}</button>
      </form>
    </Modal>
  );
}

export function AddMaterial({ courseId, module, modules = [module], folders = [], initialFolder = '', onClose, onAdded }) {
  const [moduleId, setModuleId] = useState(module.id);
  const [folder, setFolder] = useState(initialFolder);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const problem = fileProblem(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    const materials = `/courses/${courseId}/modules/${moduleId}/materials`;
    try {
      const created = await api.post(materials, {
        title,
        folder: folder.trim(),
        file_name: file.name,
        content_type: file.type || 'application/octet-stream',
      });
      try {
        await uploadFile(created.upload, file);
      } catch (uploadError) {
        // The API has saved the material by now. Remove it so students don't see a broken file.
        await api.del(`${materials}/${created.material.id}`).catch(() => {});
        throw uploadError;
      }
      onAdded();
    } catch (failure) {
      setError(failure);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Upload course file">
      <form className="space-y-3" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="material-title">Title</label>
          <input id="material-title" required maxLength={200} className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="material-file">File, up to {MAX_UPLOAD_MB} MB</label>
          <input id="material-file" type="file" required className="input" onChange={(event) => setFile(event.target.files[0] ?? null)} />
        </div>
        {modules.length > 1 && <label className="block">Module
          <select className="input" value={moduleId} onChange={(event) => setModuleId(event.target.value)}>
            {modules.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>}
        <label className="block">Folder path
          <input className="input" list="course-file-folders" maxLength={200} value={folder} placeholder="Course root" onChange={(event) => setFolder(event.target.value)} />
          <datalist id="course-file-folders">{folders.map((path) => <option key={path} value={path} />)}</datalist>
        </label>
        <ErrorNote error={error} />
        <button className="btn-primary w-full" disabled={saving}>{saving ? 'Uploading…' : 'Add material'}</button>
      </form>
    </Modal>
  );
}

function Reorder({ title, index, count, disabled, change }) {
  return <span className="ml-auto inline-flex shrink-0 gap-1">
    <button type="button" className="btn-ghost" disabled={disabled || index === 0} aria-label={`Move ${title} up`} onClick={() => change(-1)}>↑</button>
    <button type="button" className="btn-ghost" disabled={disabled || index === count - 1} aria-label={`Move ${title} down`} onClick={() => change(1)}>↓</button>
  </span>;
}

function moduleItems(module) {
  const items = [
    ...module.pages.map((item) => ({ kind: 'page', item })),
    ...(module.assignments ?? []).map((item) => ({ kind: 'work', item })),
    ...(module.linked_files ?? []).map((item) => ({ kind: 'link', item })),
    ...module.materials.map((item) => ({ kind: 'file', item })),
  ].map((entry) => ({ ...entry, key: `${entry.kind}:${entry.item.id}` }));
  const positions = new Map(module.item_order?.map((key, index) => [key, index]));
  return items.sort((a, b) => (positions.get(a.key) ?? Infinity) - (positions.get(b.key) ?? Infinity));
}

export default function Modules() {
  const { course, modules, canEdit, reload } = useOutletContext();
  const [creating, setCreating] = useState(false);
  const [addingTo, setAddingTo] = useState(null);
  const [ordering, setOrdering] = useState(false);
  const [actionError, setActionError] = useState(null);
  const base = `/courses/${course.id}/modules`;

  const act = async (action) => {
    setActionError(null);
    try {
      await action();
    } catch (problem) {
      setActionError(problem);
    }
  };

  const togglePublished = (module) =>
    act(async () => {
      await api.patch(`${base}/${module.id}`, { published: !module.published });
      await reload();
    });

  const removeModule = (module) => {
    if (!window.confirm(`Delete "${module.title}" and all of its materials?`)) return;
    act(async () => {
      await api.del(`${base}/${module.id}`);
      await reload();
    });
  };

  const removeMaterial = (module, material) => {
    if (!window.confirm(`Delete "${material.title}"?`)) return;
    act(async () => {
      await api.del(`${base}/${module.id}/materials/${material.id}`);
      await reload();
    });
  };

  const download = (module, material) =>
    act(() => openDownload(`${base}/${module.id}/materials/${material.id}/download`));

  const reorder = (path, field, keys, index, direction) => act(async () => {
    const target = index + direction;
    [keys[index], keys[target]] = [keys[target], keys[index]];
    setOrdering(true);
    try {
      await api.put(path, { [field]: keys });
      await reload();
    } finally {
      setOrdering(false);
    }
  });

  return (
    <div>
      <PageHeader title="Modules">
        {canEdit && (
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            <Plus size={16} aria-hidden="true" />
            Module
          </button>
        )}
      </PageHeader>

      <div className="mb-3"><ErrorNote error={actionError} /></div>
      {modules.length === 0 && <Empty>No modules yet.</Empty>}

      <div className="space-y-4">
        {modules.map((module, moduleIndex) => {
          const items = moduleItems(module);
          return (
          <section key={module.id} className="card overflow-hidden">
            <div className="bg-slate-100 px-4 py-3 flex flex-wrap items-center gap-3">
              <h2 className="font-semibold flex-1 min-w-[160px]">{module.title}</h2>
              {canEdit && (
                <>
                  <span className={`badge ${module.published ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'}`}>
                    {module.published ? 'Published' : 'Draft'}
                  </span>
                  <button type="button" className="text-sm link" onClick={() => togglePublished(module)}>
                    {module.published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button type="button" className="text-sm link" onClick={() => setAddingTo(module)}>Add material</button>
                  <Reorder title={module.title} index={moduleIndex} count={modules.length} disabled={ordering}
                    change={(direction) => reorder(`${base}/order`, 'module_ids', modules.map((item) => item.id), moduleIndex, direction)} />
                  <Link className="text-sm link" to={`../pages/new?module=${module.id}`}>Add page</Link>
                  <Link className="text-sm link" to={`../files?module=${module.id}`}>Link existing file</Link>
                  <button
                    type="button"
                    aria-label={`Delete ${module.title}`}
                    className="text-slate-400 hover:text-red-600"
                    onClick={() => removeModule(module)}
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </div>
            {!items.length && <div className="px-4"><Empty>No module items yet.</Empty></div>}
            <ul>
              {items.map(({ kind, item, key }, index) => (
                <li key={key} className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-4 py-3">
                  {kind === 'page' || kind === 'work' ? <>
                    <Link className="link text-sm" to={`../${kind === 'page' ? 'pages' : 'assignments'}/${item.id}`}>{item.title}</Link>
                    {item.kind === 'quiz' && <span className="text-xs text-brand-muted">Quiz</span>}
                    {canEdit && !item.published && <span className="text-xs text-brand-muted">Draft</span>}
                  </> : <>
                    <FileText size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <button type="button" className="link break-words text-left text-sm" onClick={() => download({ id: item.module_id }, item)}>{item.title}</button>
                      <div className="truncate text-xs text-slate-500">{item.file_name}</div>
                    </div>
                    {canEdit && (kind === 'link'
                      ? <button type="button" className="btn-ghost" onClick={() => act(async () => {
                        await api.del(`${base}/${module.id}/file-links/${item.id}`);
                        await reload();
                      })}>Remove link</button>
                      : <button type="button" className="btn-ghost" aria-label={`Delete ${item.title}`} onClick={() => removeMaterial(module, item)}><Trash2 size={16} /></button>)}
                  </>}
                  {canEdit && <Reorder title={item.title} index={index} count={items.length} disabled={ordering}
                    change={(direction) => reorder(`${base}/${module.id}/items/order`, 'item_ids', items.map((entry) => entry.key), index, direction)} />}
                </li>
              ))}
            </ul>
          </section>
          );
        })}
      </div>

      {canEdit && (
        <NewModule
          courseId={course.id}
          open={creating}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            reload();
          }}
        />
      )}
      {addingTo && (
        <AddMaterial
          courseId={course.id}
          module={addingTo}
          folders={[...new Set(modules.flatMap((module) => module.materials.map((file) => file.folder)).filter(Boolean))].sort()}
          onClose={() => setAddingTo(null)}
          onAdded={() => {
            setAddingTo(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
