import { useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { Empty, ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api, openDownload } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { AddMaterial } from './Modules';

export default function Files() {
  const { course, modules, canEdit, reload } = useOutletContext();
  const [params] = useSearchParams();
  const target = canEdit && modules.find((module) => module.id === params.get('module'));
  const [folder, setFolder] = useState(null);
  const [upload, setUpload] = useState(false);
  const [action, setAction] = useState({});
  const base = `/courses/${course.id}`;
  const files = useLoad(() => api.get(`${base}/files`), [base]);
  const folders = [...new Set((files.data ?? []).map((file) => file.folder).filter(Boolean))];
  const visible = (files.data ?? []).filter((file) => folder === null || file.folder === folder || (folder && file.folder.startsWith(`${folder}/`)));

  async function link(file) {
    setAction({ busy: true });
    try {
      await api.put(`${base}/modules/${target.id}/file-links`, { material_id: file.id, source_module_id: file.module_id });
      await reload();
      setAction({ saved: file.title });
    } catch (error) {
      setAction({ error });
    }
  }

  async function download(file) {
    try {
      await openDownload(`${base}/modules/${file.module_id}/materials/${file.id}/download`);
    } catch (error) {
      setAction({ error });
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Course files">
        {canEdit && <button type="button" className="btn-primary" disabled={!modules.length} onClick={() => setUpload(true)}>Upload file</button>}
      </PageHeader>
      {canEdit && !modules.length && <Link className="link" to="../modules">Create a module to upload files</Link>}
      {target && <p>Choose a file to link in <strong>{target.title}</strong>. <Link className="link" to="../modules">Back to modules</Link></p>}
      <label className="block max-w-sm">Folder
        <select className="input" value={folder === null ? 'all' : `folder:${folder}`} onChange={(event) => setFolder(event.target.value === 'all' ? null : event.target.value.slice(7))}>
          <option value="all">All folders</option>
          <option value="folder:">Course root</option>
          {folders.map((path) => <option value={`folder:${path}`} key={path}>{path}</option>)}
        </select>
      </label>
      <ErrorNote error={files.error} onRetry={files.reload} />
      <ErrorNote error={action.error} />
      {action.saved && <p role="status">Linked {action.saved}.</p>}
      {files.loading && <Loading />}
      {files.data && !visible.length && <Empty>No files in this view.</Empty>}
      <ul className="divide-y divide-brand-line">
        {visible.map((file) => <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <button type="button" className="link break-all text-left" onClick={() => download(file)}>{file.title}</button>
            <p className="break-all text-sm text-brand-muted">{file.folder || 'Course root'} · {file.module_title}{canEdit && !file.module_published ? ' (draft)' : ''}</p>
          </div>
          {target && file.module_id !== target.id && <button type="button" className="btn-secondary" disabled={action.busy || target.linked_files?.some((item) => item.id === file.id)} onClick={() => link(file)}>Link file</button>}
        </li>)}
      </ul>
      {upload && <AddMaterial courseId={course.id} module={target || modules[0]} modules={modules} folders={folders} initialFolder={folder ?? ''} onClose={() => setUpload(false)} onAdded={() => {
        setUpload(false);
        files.reload();
        reload();
      }} />}
    </div>
  );
}
