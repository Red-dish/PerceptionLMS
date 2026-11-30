import { useState } from 'react';
import { api } from '../lib/api';
import { ErrorNote } from './ui';

export default function CsvImport({ path, headers, onImported }) {
  const [file, setFile] = useState(null);
  const [state, setState] = useState({});

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true });
    try {
      if (file.size > 500_000) throw new Error('Choose a CSV file under 500 KB.');
      const result = await api.post(path, { csv: await file.text() });
      setState({ result });
      if (result.imported) await onImported();
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-semibold">Import CSV</summary>
      <form className="mt-3 space-y-3" onSubmit={submit}>
        <p className="text-sm text-brand-muted">Use UTF-8 and these column headers. Role is optional and defaults to student.</p>
        <code className="block text-sm">{headers}</code>
        <label className="block">CSV file<input className="input" type="file" accept=".csv,text/csv" required disabled={state.busy} onChange={(event) => {
          setFile(event.target.files[0] ?? null);
          setState({});
        }} /></label>
        <button className="btn-secondary" disabled={!file || state.busy}>{state.busy ? 'Importing…' : 'Import'}</button>
        <ErrorNote error={state.error} />
        {state.result && <div role="status">
          <p>{state.result.imported} imported · {state.result.failures.length} failed</p>
          <ul className="list-disc pl-5 text-sm">{state.result.failures.map(({ line, message }) => <li key={line}>Line {line}: {message}</li>)}</ul>
        </div>}
      </form>
    </details>
  );
}
