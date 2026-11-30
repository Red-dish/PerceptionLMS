import { useState } from 'react';
import { Empty, ErrorNote } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

function AttemptMarks({ attempt, path, reload }) {
  const questions = attempt.questions.filter((question) => question.type === 'short_answer' && attempt.results?.[question.id]);
  const [marks, setMarks] = useState(() => Object.fromEntries(questions.map(({ id }) => [
    id, attempt.results[id].needs_marking ? '' : attempt.results[id].points,
  ])));
  const [state, setState] = useState({});
  async function save(event) {
    event.preventDefault();
    setState({ busy: true });
    try {
      const submitted = Object.fromEntries(Object.entries(marks).filter(([, mark]) => mark !== '').map(([id, mark]) => [id, Number(mark)]));
      await api.put(`${path}/attempts/${attempt.id}/marks`, { marks: submitted });
      await reload();
      setState({ saved: true });
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <details className="rounded-lg border border-brand-line p-3">
      <summary className="cursor-pointer font-semibold">
        {attempt.student_name} · Attempt {attempt.number} · {attempt.needs_marking ? `${attempt.needs_marking} to mark` : 'Marked'}
      </summary>
      <form onSubmit={save} className="mt-3">
        <fieldset className="space-y-3" disabled={state.busy} onChange={() => setState({})}>
          <p className="text-sm text-brand-muted">Submitted {formatDateTime(attempt.submitted_at)}</p>
          {questions.map((question) => <fieldset key={question.id} className="space-y-2 rounded-lg bg-brand-paper p-3">
            <legend className="font-semibold whitespace-pre-wrap break-words">{question.text}</legend>
            <p className="whitespace-pre-wrap break-words">{attempt.answers[question.id] || 'No answer'}</p>
            {!!question.accepted_answers?.length && <p className="text-sm text-brand-muted">Accepted answers: {question.accepted_answers.join(', ')}</p>}
            <label className="block text-sm">Points out of {question.points}
              <input className="input max-w-28" type="number" min={0} max={question.points} value={marks[question.id]} onChange={(event) => setMarks({ ...marks, [question.id]: event.target.value })} />
            </label>
          </fieldset>)}
          <ErrorNote error={state.error} />
          {state.saved && <p role="status">Marks saved.</p>}
          <button className="btn-primary" disabled={Object.values(marks).every((mark) => mark === '')}>{state.busy ? 'Saving…' : 'Save short-answer marks'}</button>
        </fieldset>
      </form>
    </details>
  );
}

export default function QuizMarking({ attempts, path, reload }) {
  const [pendingOnly, setPendingOnly] = useState(false);
  const submitted = attempts.filter((attempt) => attempt.submitted_at && attempt.questions.some((question) => question.type === 'short_answer' && attempt.results?.[question.id]));
  const visible = pendingOnly ? submitted.filter((attempt) => attempt.needs_marking) : submitted;
  return (
    <section className="card space-y-3 p-4" aria-labelledby="quiz-marking-heading">
      <h2 id="quiz-marking-heading" className="font-semibold">Mark short answers</h2>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={pendingOnly} onChange={(event) => setPendingOnly(event.target.checked)} /> Only attempts awaiting marking</label>
      {!visible.length && <Empty>{pendingOnly ? 'No attempts are waiting for short-answer marks.' : 'No short-answer attempts submitted yet.'}</Empty>}
      {visible.map((attempt) => <AttemptMarks key={attempt.id} attempt={attempt} path={path} reload={reload} />)}
    </section>
  );
}
