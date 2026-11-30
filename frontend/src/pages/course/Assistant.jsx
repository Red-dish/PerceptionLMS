import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AlertTriangle, BookOpen, Send } from 'lucide-react';
import { ErrorNote } from '../../components/ui';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';

// v3 Feature A: the course assistant. It answers only from the unit documents the lecturer
// approved, names its source, and says "I cannot confirm" when the documents don't say.

function Answer({ entry }) {
  const { reply } = entry;
  return (
    <div className="space-y-2">
      <p className="text-left"><span className="inline-block max-w-full whitespace-pre-wrap break-words rounded-md bg-brand-mint px-3 py-1.5 text-left text-sm text-brand-ink">{entry.question}</span></p>
      <div className="space-y-2 break-words rounded-lg border border-brand-line bg-white px-3 py-2 text-sm">
        {reply.conflict && (
          <p className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-amber-900"><AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            Conflicting sources: check the current official Canvas page.</p>
        )}
        {!reply.can_confirm && <span className="badge bg-slate-200 text-slate-700">Cannot confirm</span>}
        <p className="whitespace-pre-wrap">{reply.answer}</p>
        {reply.sources.length > 0 && (
          <ul className="space-y-1 border-t border-slate-200 pt-2 text-xs text-brand-muted">
            {reply.sources.map((source, index) => (
              <li key={index}><BookOpen size={12} className="mr-1 inline" aria-hidden="true" />
                Source: {source.document}, page {source.page}: “{source.quote}”</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Documents({ course, canEdit }) {
  const base = `/courses/${course.id}`;
  const docs = useLoad(() => api.get(`${base}/assistant/documents`), [base]);
  const files = useLoad(() => (canEdit ? api.get(`${base}/files`) : Promise.resolve([])), [base, canEdit]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const ready = new Set((docs.data || []).map((doc) => doc.material_id));

  async function prepare(file) {
    setBusy(file.id);
    setError(null);
    try {
      await api.post(`${base}/modules/${file.module_id}/materials/${file.id}/ingest`);
      await docs.reload();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(null);
    }
  }

  return (
    <details className="rounded-lg border border-brand-line px-3 py-2 text-sm" open={canEdit && !docs.data?.length}>
      <summary className="cursor-pointer font-semibold">Documents the assistant answers from ({docs.data?.length ?? '…'})</summary>
      <ul className="mt-2 space-y-1 text-brand-muted">
        {(docs.data || []).map((doc) => <li key={doc.material_id}>{doc.document}</li>)}
        {docs.data?.length === 0 && <li>None yet.</li>}
      </ul>
      {canEdit && files.data && (
        <div className="mt-3 border-t border-slate-200 pt-3">
          <p className="mb-2 text-xs text-brand-muted">Lecturers: choose which course files (PDF, TXT or MD) the assistant may use. Never add student records.</p>
          <ul className="space-y-1">
            {files.data.filter((file) => /\.(pdf|txt|md)$/i.test(file.file_name)).map((file) => (
              <li key={file.id} className="flex items-center justify-between gap-2">
                <span>{file.title} <span className="text-xs text-brand-muted">({file.file_name})</span></span>
                <button type="button" className="link text-xs" disabled={busy === file.id} onClick={() => prepare(file)}>
                  {busy === file.id ? 'Preparing…' : ready.has(file.id) ? 'Refresh' : 'Use for assistant'}
                </button>
              </li>
            ))}
          </ul>
          <ErrorNote error={error} />
        </div>
      )}
    </details>
  );
}

export default function Assistant() {
  const { course, canEdit } = useOutletContext();
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(null);

  async function ask(event) {
    event.preventDefault();
    const text = question.trim();
    if (!text) return;
    setAsking(true);
    setError(null);
    try {
      const reply = await api.post(`/courses/${course.id}/chat`, { question: text });
      setHistory((old) => [...old, { question: text, reply }]);
      setQuestion('');
    } catch (failure) {
      setError(failure);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="w-full max-w-3xl space-y-3">
      <header>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-brand-ink">Course assistant</h1>
        <p className="mt-1 text-sm text-brand-muted">Ask about {course.code}. Answers cite the unit documents.</p>
      </header>
      <section aria-label="Conversation" className="card overflow-hidden rounded-lg">
        <div role="log" aria-label="Chat messages" className="space-y-2 bg-brand-paper/60 p-3">
          {history.length === 0 && <p className="text-sm text-brand-muted">Try “What is {course.code} about?” or “When is A3 due?”</p>}
          {history.map((entry, index) => <Answer key={index} entry={entry} />)}
          {asking && <p role="status" className="text-sm text-brand-muted">Checking the unit documents… The first reply can take a minute.</p>}
        </div>
        <div className="space-y-2 border-t border-brand-line p-3">
          <ErrorNote error={error} />
          <form onSubmit={ask} className="flex gap-2">
            <label htmlFor="assistant-question" className="sr-only">Your question</label>
            <input id="assistant-question" className="input min-w-0 flex-1 rounded-md" maxLength={500} placeholder="Ask about this unit" value={question}
              disabled={asking} onChange={(event) => setQuestion(event.target.value)} />
            <button className="btn-primary shrink-0 rounded-md" disabled={asking || question.trim().length < 2}><Send size={16} aria-hidden="true" /> Ask</button>
          </form>
          <p className="text-xs text-brand-muted">AI answers can be wrong. Check Canvas for assessment dates and rules. Your questions are not linked to your grades.</p>
        </div>
      </section>
      <Documents course={course} canEdit={canEdit} />
    </div>
  );
}
