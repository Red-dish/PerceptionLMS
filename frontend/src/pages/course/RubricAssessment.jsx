import { useState } from 'react';
import { ErrorNote } from '../../components/ui';
import { api } from '../../lib/api';

export function CompletedRubric({ assessment }) {
  if (!assessment) return null;
  return (
    <details className="mt-3 space-y-2 text-sm">
      <summary className="cursor-pointer font-semibold">{assessment.rubric_title} · {assessment.score}/{assessment.points_possible} points</summary>
      <ul className="divide-y divide-brand-line">
        {assessment.criteria.map((criterion) => <li key={criterion.criterion_id} className="py-2">
          <p className="font-semibold">{criterion.title}</p>
          <p>{criterion.rating_title} · {criterion.points}/{criterion.max_points}</p>
          {criterion.comment && <p className="whitespace-pre-wrap break-words">{criterion.comment}</p>}
        </li>)}
      </ul>
    </details>
  );
}

export default function RubricAssessment({ rubric, submission, assignment, path, onSaved, next }) {
  const previous = submission.rubric_assessment;
  const [ratings, setRatings] = useState(() => Object.fromEntries(rubric.criteria.map((criterion) => [
    criterion.id, criterion.ratings.find((rating) => previous?.criteria.some((item) => item.criterion_id === criterion.id && item.rating_id === rating.id))?.id ?? '',
  ])));
  const [comments, setComments] = useState(() => Object.fromEntries(previous?.criteria.map((item) => [item.criterion_id, item.comment]) ?? []));
  const [feedback, setFeedback] = useState(submission.feedback ?? '');
  const [release, setRelease] = useState(submission.released);
  const [state, setState] = useState({});
  const complete = rubric.criteria.every((criterion) => ratings[criterion.id]);
  const score = rubric.criteria.reduce((total, criterion) => total + (criterion.ratings.find((rating) => rating.id === ratings[criterion.id])?.points ?? 0), 0);

  async function save(goNext) {
    setState({ busy: true });
    try {
      const currentComments = Object.fromEntries(rubric.criteria.map((criterion) => [criterion.id, comments[criterion.id] ?? '']));
      const grade = await api.put(`${path}/submissions/${submission.student_id}/rubric-grade`, { ratings, comments: currentComments, feedback, release });
      await onSaved(goNext);
      setState({ saved: grade.mark });
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <form className="card p-4" onSubmit={(event) => { event.preventDefault(); save(false); }}>
      <fieldset className="space-y-3" disabled={state.busy} onChange={() => setState({})}>
        <h2 className="font-semibold">{rubric.title}</h2>
        <CompletedRubric assessment={previous} />
        {rubric.criteria.map((criterion) => <fieldset className="space-y-2 border-t border-brand-line pt-2" key={criterion.id}>
          <legend className="font-semibold">{criterion.title}</legend>
          {criterion.description && <p className="text-sm text-brand-muted">{criterion.description}</p>}
          {criterion.ratings.map((rating) => <label key={rating.id} className="flex items-start gap-2 text-sm">
            <input type="radio" className="mt-1" name={criterion.id} required checked={ratings[criterion.id] === rating.id} onChange={() => setRatings({ ...ratings, [criterion.id]: rating.id })} />
            <span>{rating.title} · {rating.points} points{rating.description && <span className="block text-brand-muted">{rating.description}</span>}</span>
          </label>)}
          <label className="block text-sm">Criterion comment<textarea className="input" maxLength={2000} value={comments[criterion.id] ?? ''} onChange={(event) => setComments({ ...comments, [criterion.id]: event.target.value })} /></label>
        </fieldset>)}
        <p className="text-sm">{score}/{rubric.points_possible} rubric points</p>
        <label className="block">Feedback<textarea className="input" rows={4} maxLength={5000} value={feedback} onChange={(event) => setFeedback(event.target.value)} /></label>
        <label className="flex gap-2"><input type="checkbox" checked={release} onChange={(event) => setRelease(event.target.checked)} /> Release to the student</label>
        <ErrorNote error={state.error} />
        {state.saved !== undefined && <p role="status">Saved {state.saved}/{assignment.max_mark}.</p>}
        <button className="btn-primary" disabled={!complete}>{state.busy ? 'Saving…' : 'Save rubric grade'}</button>
        {next && <button type="button" className="btn-ghost" disabled={!complete} onClick={() => save(true)}>Save and next</button>}
      </fieldset>
    </form>
  );
}
