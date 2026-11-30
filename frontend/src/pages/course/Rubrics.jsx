import { useState } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import { Empty, ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';

const newRating = () => ({ title: '', description: '', points: 0 });
const newCriterion = () => ({ title: '', description: '', ratings: [newRating()] });

function RubricEditor({ rubric, path, onClose }) {
  const [title, setTitle] = useState(rubric?.title ?? '');
  const [criteria, setCriteria] = useState(rubric?.criteria ?? [newCriterion()]);
  const [state, setState] = useState({});
  const changeCriterion = (index, changes) => setCriteria(criteria.map((criterion, i) => i === index ? { ...criterion, ...changes } : criterion));
  const changeRating = (index, ratingIndex, changes) => changeCriterion(index, {
    ratings: criteria[index].ratings.map((rating, i) => i === ratingIndex ? { ...rating, ...changes } : rating),
  });

  async function save(event) {
    event.preventDefault();
    setState({ busy: true });
    try {
      const body = {
        title: title.trim(),
        criteria: criteria.map(({ title, description, ratings }) => ({
          title: title.trim(), description, ratings: ratings.map(({ title, description, points }) => ({ title: title.trim(), description, points: Number(points) })),
        })),
      };
      if (rubric) {
        if (criteria === rubric.criteria) await api.patch(`${path}/${rubric.id}`, { title: body.title });
        else await api.patch(`${path}/${rubric.id}`, body);
      } else {
        await api.post(path, body);
      }
      await onClose(true);
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <form className="card p-4" onSubmit={save}>
      <fieldset className="space-y-4" disabled={state.busy}>
        <label className="block">Rubric title<input className="input" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        {criteria.map((criterion, index) => <fieldset key={index} className="space-y-3 rounded-lg border border-brand-line p-3">
          <legend className="px-2 font-semibold">Criterion {index + 1}</legend>
          <label className="block">Title<input className="input" required maxLength={200} value={criterion.title} onChange={(event) => changeCriterion(index, { title: event.target.value })} /></label>
          <label className="block">Description<textarea className="input" maxLength={2000} value={criterion.description} onChange={(event) => changeCriterion(index, { description: event.target.value })} /></label>
          {criterion.ratings.map((rating, ratingIndex) => <fieldset key={ratingIndex} className="grid items-end gap-2 rounded-lg bg-brand-paper p-3 sm:grid-cols-[2fr_3fr_1fr_auto]">
            <legend className="px-1 text-sm">Rating {ratingIndex + 1}</legend>
            <label>Title<input className="input" required maxLength={100} value={rating.title} onChange={(event) => changeRating(index, ratingIndex, { title: event.target.value })} /></label>
            <label>Description<input className="input" maxLength={1000} value={rating.description} onChange={(event) => changeRating(index, ratingIndex, { description: event.target.value })} /></label>
            <label>Points<input className="input" type="number" required min={0} max={1000} value={rating.points} onChange={(event) => changeRating(index, ratingIndex, { points: event.target.value })} /></label>
            <button type="button" className="btn-ghost" disabled={criterion.ratings.length <= 1} onClick={() => changeCriterion(index, { ratings: criterion.ratings.filter((_, i) => i !== ratingIndex) })}>Remove rating</button>
          </fieldset>)}
          <button type="button" className="btn-secondary" disabled={criterion.ratings.length >= 10} onClick={() => changeCriterion(index, { ratings: [...criterion.ratings, newRating()] })}>Add rating</button>
          <button type="button" className="btn-ghost ml-2" disabled={criteria.length <= 1} onClick={() => setCriteria(criteria.filter((_, i) => i !== index))}>Remove criterion</button>
        </fieldset>)}
        <button type="button" className="btn-secondary" disabled={criteria.length >= 30} onClick={() => setCriteria([...criteria, newCriterion()])}>Add criterion</button>
        <ErrorNote error={state.error} />
        <div className="flex gap-2">
          <button className="btn-primary">{state.busy ? 'Saving…' : 'Save rubric'}</button>
          <button type="button" className="btn-ghost" onClick={() => onClose(false)}>Cancel</button>
        </div>
      </fieldset>
    </form>
  );
}

export default function Rubrics() {
  const { course, canEdit } = useOutletContext();
  const path = `/courses/${course.id}/rubrics`;
  const load = useLoad(() => canEdit ? api.get(path) : null, [path, canEdit]);
  const [editor, setEditor] = useState(null);
  const [state, setState] = useState({});
  if (!canEdit) return <Navigate to={`/courses/${course.id}`} replace />;

  async function remove(rubric) {
    if (!window.confirm(`Delete “${rubric.title}”?`)) return;
    setState({ busy: true });
    try {
      await api.del(`${path}/${rubric.id}`);
      await load.reload();
      setState({});
    } catch (error) {
      setState({ error });
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Rubrics">
        <button type="button" className="btn-primary" disabled={!!editor || state.busy} onClick={() => setEditor({})}>New rubric</button>
      </PageHeader>
      <ErrorNote error={load.error} onRetry={load.reload} />
      <ErrorNote error={state.error} />
      {load.loading && <Loading />}
      {editor ? <RubricEditor rubric={editor.rubric} path={path} onClose={async (saved) => {
        if (saved) await load.reload();
        setEditor(null);
      }} /> : <>
        {load.data?.length === 0 && <Empty>No rubrics yet.</Empty>}
        {load.data?.map((rubric) => <div key={rubric.id} className="card flex flex-wrap items-center justify-between gap-2 p-4">
          <div>
            <h2 className="font-semibold">{rubric.title}</h2>
            <p className="text-sm text-brand-muted">{rubric.criteria.length} criteria · {rubric.points_possible} points · Used in {rubric.assignment_ids.length} assignments</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" disabled={state.busy} onClick={() => setEditor({ rubric })}>Edit</button>
            <button type="button" className="btn-danger" disabled={state.busy || !!rubric.assignment_ids.length} onClick={() => remove(rubric)}>Delete</button>
          </div>
        </div>)}
      </>}
    </div>
  );
}
