"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './Tasks.module.css';
import { TaskEffortGuide } from '@/components/StudyGuides';
import { MoodIcon } from '@/components/MoodPacingCheckIn';

const blankTask = { text: '', details: '', priority: 'medium', deadline: '', completed: false };

function formatTaskDeadline(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
}

function ChoiceIcon({ name }) {
  const icons = {
    low: <><rect x="3" y="7" width="17" height="10" rx="2"/><path d="M20 10h1.5v4H20"/><path d="M6 10h3v4H6z"/></>,
    steady: <><rect x="3" y="7" width="17" height="10" rx="2"/><path d="M20 10h1.5v4H20"/><path d="M6 10h3v4H6zm5 0h3v4h-3z"/></>,
    high: <><rect x="3" y="7" width="17" height="10" rx="2"/><path d="M20 10h1.5v4H20"/><path d="M6 10h3v4H6zm5 0h3v4h-3zm5 0h2v4h-2z"/></>,
    'small-steps': <><path d="M5 5h2v2H5zM10 6h9M5 11h2v2H5zM10 12h9M5 17h2v2H5zM10 18h9"/></>,
    'clear-structure': <><rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 10h17M10 10v10"/></>,
    'short-sessions': <><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6M12 2v3"/></>,
    momentum: <><path d="M4 17 10 11l4 3 6-8"/><path d="M14 6h6v6"/></>,
    deadline: <><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4M16.5 3v4M3.5 10h17M8 14h2m4 0h2m-8 3h2"/></>,
    balanced: <><path d="M4 7h16M6 12h12M8 17h8"/><circle cx="7" cy="7" r="1"/><circle cx="17" cy="12" r="1"/><circle cx="10" cy="17" r="1"/></>,
    hardest: <><path d="m3 19 6-9 4 5 3-4 5 8H3Z"/><path d="M14 5v5m0-5h5l-2.5 2L19 9h-5"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name] || <circle cx="12" cy="12" r="8"/>}</svg>;
}

export default function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const taskNameInputRef = useRef(null);
  const [draft, setDraft] = useState(blankTask);
  const [isNew, setIsNew] = useState(false);
  const [filter, setFilter] = useState('active');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [listAnalysis, setListAnalysis] = useState(null);
  const [listAnalyzing, setListAnalyzing] = useState(false);
  const [listApplying, setListApplying] = useState(false);
  const [showListCheckIn, setShowListCheckIn] = useState(false);
  const [showRecommendationModal, setShowRecommendationModal] = useState(false);
  const [lastAppliedListAnalysis, setLastAppliedListAnalysis] = useState(null);
  const [studentMood, setStudentMood] = useState('');
  const [energyLevel, setEnergyLevel] = useState('');
  const [supportStyle, setSupportStyle] = useState('');
  const [reorderPreference, setReorderPreference] = useState('balanced');
  const [listError, setListError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/todos')
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load tasks.');
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setTasks(list);
        if (list.length) {
          setSelectedId(list[0].id);
          setDraft({ text: list[0].text || '', details: list[0].details || '', priority: list[0].priority || 'medium', deadline: list[0].deadline ? new Date(list[0].deadline).toISOString().slice(0, 10) : '', completed: Boolean(list[0].completed) });
        }
      })
      .catch(requestError => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (isNew) taskNameInputRef.current?.focus();
  }, [isNew]);

  useEffect(() => {
    if (!showListCheckIn) return;
    function handleEscape(event) {
      if (event.key === 'Escape' && !listAnalyzing) setShowListCheckIn(false);
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showListCheckIn, listAnalyzing]);

  useEffect(() => {
    if (!showRecommendationModal) return;
    function handleEscape(event) {
      if (event.key === 'Escape' && !listApplying) setShowRecommendationModal(false);
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showRecommendationModal, listApplying]);

  const visibleTasks = useMemo(() => tasks.filter(task => filter === 'all' || (filter === 'active' ? !task.completed : task.completed)), [tasks, filter]);
  const activeCount = tasks.filter(task => !task.completed).length;

  async function reorderTasks(sourceId, targetId) {
    if (!sourceId || sourceId === targetId) return;
    const nextVisible = [...visibleTasks];
    const sourceIndex = nextVisible.findIndex(task => task.id === sourceId);
    const targetIndex = nextVisible.findIndex(task => task.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const [moving] = nextVisible.splice(sourceIndex, 1);
    nextVisible.splice(targetIndex, 0, moving);
    const visibleIds = new Set(nextVisible.map(task => task.id));
    let visibleIndex = 0;
    const previousTasks = tasks;
    const nextTasks = tasks.map(task => visibleIds.has(task.id) ? nextVisible[visibleIndex++] : task);
    setTasks(nextTasks); setListAnalysis(null); setDraggedTaskId(null); setError('');
    try {
      const response = await fetch('/api/todos/reorder', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: nextTasks.map(task => task.id) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save the new task order.');
    } catch (requestError) {
      setTasks(previousTasks);
      setError(requestError.message);
    }
  }

  function startTaskDrag(event, taskId) {
    if (!event.target.closest('[data-task-drag-handle="true"]')) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', taskId);
    setDraggedTaskId(taskId);
  }

  function openTask(task) {
    setSelectedId(task.id);
    setDraft({ text: task.text || '', details: task.details || '', priority: task.priority || 'medium', deadline: task.deadline ? new Date(task.deadline).toISOString().slice(0, 10) : '', completed: Boolean(task.completed) });
    setIsNew(false);
    setAnalysis(null);
    setError('');
    setNotice('');
  }

  function startNewTask() {
    setSelectedId(null);
    setDraft({ ...blankTask });
    setIsNew(true);
    setAnalysis(null);
    setError('');
    setNotice('');
  }

  function updateDraft(key, value) {
    setDraft(current => ({ ...current, [key]: value }));
    setAnalysis(null);
  }

  async function saveTask(event) {
    event.preventDefault();
    if (!draft.text.trim() || saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch(isNew ? '/api/todos' : `/api/todos/${selectedId}`, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: draft.text.trim(), details: draft.details.trim(), priority: draft.priority, deadline: draft.deadline || null, completed: draft.completed }),
      });
      const task = await response.json();
      if (!response.ok) throw new Error(task.error || 'Could not save this task.');
      setTasks(current => isNew ? [task, ...current] : current.map(item => item.id === task.id ? task : item));
      setListAnalysis(null);
      setSelectedId(task.id);
      setIsNew(false);
      setDraft({ text: task.text, details: task.details || '', priority: task.priority || 'medium', deadline: task.deadline ? new Date(task.deadline).toISOString().slice(0, 10) : '', completed: Boolean(task.completed) });
      setNotice('Task saved.');
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  async function toggleCompleted(task) {
    setError('');
    const completed = !task.completed;
    try {
      const response = await fetch(`/api/todos/${task.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ completed }) });
      const updated = await response.json();
      if (!response.ok) throw new Error(updated.error || 'Could not update task status.');
      setTasks(current => current.map(item => item.id === updated.id ? updated : item));
      setListAnalysis(null);
      if (selectedId === updated.id && !isNew) setDraft(current => ({ ...current, completed }));
    } catch (requestError) { setError(requestError.message); }
  }

  async function deleteTask() {
    if (!selectedId || isNew || !window.confirm('Delete this task? This cannot be undone.')) return;
    setError(''); setNotice('');
    try {
      const response = await fetch(`/api/todos/${selectedId}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not delete task.');
      const remaining = tasks.filter(task => task.id !== selectedId);
      setTasks(remaining);
      setListAnalysis(null);
      setAnalysis(null);
      if (remaining.length) openTask(remaining[0]);
      else startNewTask();
      setNotice('Task deleted.');
    } catch (requestError) { setError(requestError.message); }
  }

  async function analyzeTask() {
    if (!draft.text.trim() || analyzing) return;
    setAnalyzing(true); setError(''); setNotice(''); setAnalysis(null);
    try {
      const response = await fetch('/api/ai/study-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'task', message: draft.text.trim(), taskDetails: `${draft.details.trim()}${draft.deadline ? `\nDeadline: ${draft.deadline}` : ''}` }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not analyze this task.');
      setAnalysis(data.analysis);
    } catch (requestError) { setError(requestError.message); }
    finally { setAnalyzing(false); }
  }

  async function analyzeTaskList() {
    if (!activeCount || listAnalyzing) return;
    setListAnalyzing(true); setListError(''); setListAnalysis(null);
    try {
      const response = await fetch('/api/ai/study-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'task-list', message: 'Recommend an order for my active tasks based on my check-in.', reorderPreference, studentMood, energyLevel, supportStyle, taskIds: tasks.map(task => task.id) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not analyze your task list.');
      setListAnalysis({ ...data.analysis, taskIds: tasks.map(task => task.id), orderedTasks: data.analysis.orderedTasks.map(item => ({ ...item, title: tasks.find(task => task.id === item.id)?.text || 'Task removed' })) });
      setShowListCheckIn(false);
      setShowRecommendationModal(true);
    } catch (requestError) { setListError(requestError.message); }
    finally { setListAnalyzing(false); }
  }

  async function applySuggestedOrder() {
    if (!listAnalysis || listApplying) return;
    const currentIds = tasks.map(task => task.id);
    if (currentIds.length !== listAnalysis.taskIds.length || currentIds.some((id, index) => id !== listAnalysis.taskIds[index])) {
      setListError('Your task list changed after the analysis. Analyze it again to get an up-to-date order.');
      setListAnalysis(null);
      return;
    }
    const orderedIds = [...listAnalysis.orderedTasks.map(item => item.id), ...listAnalysis.completedIds];
    setListApplying(true); setListError('');
    try {
      const response = await fetch('/api/todos/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save the suggested order.');
      const positions = new Map(orderedIds.map((id, index) => [id, index]));
      setTasks(current => [...current].sort((a, b) => positions.get(a.id) - positions.get(b.id)).map((task, orderIndex) => ({ ...task, orderIndex })));
      setLastAppliedListAnalysis(listAnalysis);
      setListAnalysis(null);
      setShowRecommendationModal(false);
      setNotice('Suggested task order applied.');
    } catch (requestError) { setListError(requestError.message); }
    finally { setListApplying(false); }
  }

  function closeRecommendation() {
    if (listApplying) return;
    setShowRecommendationModal(false);
    setListAnalysis(null);
    setListError('');
  }

  return <section className={styles.page} data-page="tasks">
    <header className={styles.header}>
      <div><p className="ifocus-page-eyebrow">PLAN &amp; ORGANIZE</p><h1 className="ifocus-page-title">Tasks</h1><p className="ifocus-page-description">Keep the details, next steps, and support for each task together.</p></div>
      <div className={styles.headerRight}>
        <button type="button" className={styles.headerAnalyzeButton} onClick={() => setShowListCheckIn(true)} disabled={!activeCount || listAnalyzing} aria-label="Analyze my list with AI">
          {listAnalyzing ? <><span className={styles.spinner} />Analyzing…</> : 'Analyze my list with AI'}
        </button>
        <div className={styles.headerCount}><strong>{activeCount}</strong><span>active tasks</span></div>
      </div>
    </header>

    <div className={styles.workspace}>
      <aside className={`${styles.panel} ${styles.listPanel}`}>
        <div className={styles.listHeader}><div><h2>Your task list</h2><span>{tasks.length} total</span></div><button className={styles.addButton} type="button" onClick={startNewTask} aria-label="Add a task"><span aria-hidden="true">+</span> Add task</button></div>
        <div className={styles.filters} role="group" aria-label="Filter tasks">
          {[["active", "Active"], ["all", "All"], ["done", "Completed"]].map(([value, label]) => <button type="button" key={value} className={filter === value ? styles.filterActive : ''} onClick={() => setFilter(value)}>{label}<span>{value === 'active' ? activeCount : value === 'done' ? tasks.length - activeCount : tasks.length}</span></button>)}
        </div>
        {lastAppliedListAnalysis && <button type="button" className={styles.reviewSuggestionButton} onClick={() => setShowRecommendationModal(true)}>Review previous AI suggestion</button>}
        <TaskEffortGuide />
        {(listAnalysis || listError) && <section className={styles.listRecommendationPanel} aria-live="polite">
          {listError && <p className={styles.error} role="alert">{listError}</p>}
          {listAnalysis && <div className={styles.listRecommendation}>
            <p>{listAnalysis.summary}</p>
            <ol>{listAnalysis.orderedTasks.map((item, index) => {
              const task = tasks.find(candidate => candidate.id === item.id);
              return <li key={item.id}><span>{index + 1}</span><div><strong>{task?.text || 'Task'}</strong><small>{item.reason}</small></div></li>;
            })}</ol>
            <button type="button" className={styles.applyOrderButton} onClick={applySuggestedOrder} disabled={listApplying}>
              {listApplying ? 'Saving order…' : 'Apply suggested order'}
            </button>
            <button type="button" className={styles.dismissOrderButton} onClick={() => setListAnalysis(null)} disabled={listApplying}>Keep current order</button>
          </div>}
        </section>}
        <div className={styles.taskList}>
          {loading ? <p className={styles.listMessage}>Loading tasks…</p> : visibleTasks.length ? visibleTasks.map(task => <div className={`${styles.taskItem} ${selectedId === task.id && !isNew ? styles.taskSelected : ''} ${draggedTaskId === task.id ? styles.taskDragging : ''}`} key={task.id} draggable onDragStart={event => startTaskDrag(event, task.id)} onDragOver={event => { if (draggedTaskId) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } }} onDrop={event => { event.preventDefault(); const sourceId = event.dataTransfer.getData('text/plain') || draggedTaskId; void reorderTasks(sourceId, task.id); }} onDragEnd={() => setDraggedTaskId(null)}>
            <button type="button" className={styles.taskDragHandle} data-task-drag-handle="true" aria-label={`Reorder ${task.text}`} title="Drag to reorder"><svg viewBox="0 0 12 18" aria-hidden="true"><circle cx="3" cy="3" r="1.25"/><circle cx="9" cy="3" r="1.25"/><circle cx="3" cy="9" r="1.25"/><circle cx="9" cy="9" r="1.25"/><circle cx="3" cy="15" r="1.25"/><circle cx="9" cy="15" r="1.25"/></svg></button>
            <button type="button" className={`${styles.taskCheck} ${task.completed ? styles.taskChecked : ''}`} aria-label={task.completed ? `Mark ${task.text} active` : `Mark ${task.text} complete`} onClick={() => toggleCompleted(task)}>{task.completed ? <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-9" /></svg> : null}</button>
            <button type="button" className={styles.taskSelect} onClick={() => openTask(task)}>
              <strong>{task.text}</strong>
              {task.deadline && <small className={styles.taskDeadline}>Due {formatTaskDeadline(task.deadline)}</small>}
            </button>
            <span className={styles.effortBadge} data-effort={task.priority || 'medium'}>{task.priority || 'medium'}</span>
          </div>) : <div className={styles.emptyList}><span>No tasks here yet.</span><button type="button" onClick={startNewTask}>Add your first task</button></div>}
        </div>
      </aside>

      <div className={styles.editorColumn}>
        <form className={`${styles.panel} ${styles.editorPanel}`} onSubmit={saveTask}>
          <div className={styles.editorHeader}><div><span className={styles.eyebrow}>{isNew ? 'NEW TASK' : draft.completed ? 'COMPLETED TASK' : 'TASK DETAILS'}</span><h2>{isNew ? 'Create a task' : (draft.text || 'Task details')}</h2></div>{!isNew && <button className={styles.deleteButton} type="button" onClick={deleteTask}>Delete</button>}</div>
          <label className={styles.field}><span>Task name</span><input ref={taskNameInputRef} value={draft.text} maxLength={180} placeholder="e.g. Finish the nervous system concept map" onChange={event => updateDraft('text', event.target.value)} required /></label>
          <label className={styles.deadlineField}><span><b>Deadline</b><small>Optional · helps AI prioritize time-sensitive work</small></span><input type="date" value={draft.deadline} onChange={event => updateDraft('deadline', event.target.value)} aria-label="Task deadline" /></label>
          <div className={styles.field}><label htmlFor="task-details">Task details and context</label><textarea id="task-details" value={draft.details} maxLength={4000} rows={4} placeholder="What exactly do you need to do? Add assignment instructions, what you have completed, or where you are stuck. More context helps Study AI give specific steps." onChange={event => updateDraft('details', event.target.value)} /><small>{draft.details.length}/4000 · Only include details that will help with this task.</small></div>
          <label className={styles.priorityField}><span>Effort level</span><select value={draft.priority} onChange={event => updateDraft('priority', event.target.value)}><option value="low">Low effort</option><option value="medium">Medium effort</option><option value="high">High effort</option></select></label>
          <div className={styles.editorActions}><button className={styles.saveButton} type="submit" disabled={saving || !draft.text.trim()}>{saving ? 'Saving…' : isNew ? 'Save task' : 'Save changes'}</button><button className={styles.analyzeButton} type="button" onClick={analyzeTask} disabled={analyzing || !draft.text.trim()}>{analyzing ? <><span className={styles.spinner} />Analyzing task…</> : 'Analyze with Study AI'}</button></div>
          {error && <p className={styles.error} role="alert">{error}</p>}{notice && <p className={styles.notice} role="status">{notice}</p>}
        </form>

        <section className={`${styles.panel} ${styles.analysisPanel}`} aria-live="polite">
          <div className={styles.analysisHeading}><span className={styles.aiMark} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/><circle cx="12" cy="12" r="5"/></svg></span><div><span className={styles.eyebrow}>STUDY AI</span><h2>Task-specific support</h2></div></div>
          {analysis ? <div className={styles.analysisContent}>
            <div className={styles.analysisSummary}><span>Task breakdown</span><p>{analysis.summary}</p></div>
            <div className={styles.firstStep}><span>Start here</span><p>{analysis.firstStep}</p></div>
            <div className={styles.analysisSteps}><h3>Suggested steps</h3><ol>{analysis.steps.map((step, index) => <li key={`${index}-${step}`}><span>{index + 1}</span><p>{step}</p></li>)}</ol></div>
            {analysis.likelyChallenge && <div className={styles.challenge}><strong>Potential sticking point</strong><p>{analysis.likelyChallenge}</p></div>}
            {analysis.followUp && <div className={styles.followUp}><strong>To make this more specific</strong><p>{analysis.followUp}</p></div>}
          </div> : <div className={styles.analysisEmpty}><strong>Get help with this exact task.</strong><p>Add the instructions or explain where you are stuck, then choose <b>Analyze with Study AI</b>. It will suggest a clear first step and a practical breakdown.</p><span>Study AI uses your task name and details for this request.</span></div>}
        </section>
      </div>
    </div>
    {showListCheckIn && <div className={styles.modalBackdrop} onMouseDown={event => { if (event.target === event.currentTarget && !listAnalyzing) setShowListCheckIn(false); }}>
      <section className={`${styles.panel} ${styles.checkInModal}`} role="dialog" aria-modal="true" aria-labelledby="list-checkin-title">
        <div className={styles.checkInHeader}><div><span className={styles.eyebrow}>PERSONALIZE YOUR PLAN</span><h2 id="list-checkin-title">A quick check-in</h2><p>Your answers help Study AI suggest an order that fits how you feel and work today.</p></div><button type="button" className={styles.modalClose} onClick={() => setShowListCheckIn(false)} aria-label="Close check-in" disabled={listAnalyzing}>×</button></div>
        <div className={styles.checkInQuestions}>
          <fieldset className={styles.checkInGroup}><legend>How are you feeling right now?</legend><div className={styles.moodOptions}>{[
            ['stressed', 'Stressed', 'stressed'], ['distracted', 'Distracted', 'distracted'], ['focused', 'Focused', 'focused'], ['energized', 'Energy', 'energy'],
          ].map(([value, label, face]) => <button key={value} type="button" data-face={face} className={`${styles.checkInChoice} ${styles.moodChoice} ${studentMood === value ? styles.choiceSelected : ''}`} aria-pressed={studentMood === value} onClick={() => setStudentMood(value)}><span className={styles.choiceIcon}><MoodIcon mood={{ label, face }} /></span><strong>{label}</strong></button>)}</div></fieldset>
          <fieldset className={styles.checkInGroup}><legend>How much energy do you have?</legend><div className={styles.choiceRow}>{[
            ['low', 'Low'], ['steady', 'Some'], ['high', 'High'],
          ].map(([value, label]) => <button key={value} type="button" data-choice={value} className={`${styles.checkInChoice} ${energyLevel === value ? styles.choiceSelected : ''}`} aria-pressed={energyLevel === value} onClick={() => setEnergyLevel(value)}><span className={styles.choiceIcon}><ChoiceIcon name={value} /></span><strong>{label}</strong></button>)}</div></fieldset>
          <fieldset className={styles.checkInGroup}><legend>What helps you get started?</legend><div className={styles.choiceRow}>{[
            ['small-steps', 'Small first steps'], ['clear-structure', 'Clear structure'], ['short-sessions', 'Short work blocks'],
          ].map(([value, label]) => <button key={value} type="button" data-choice={value} className={`${styles.checkInChoice} ${supportStyle === value ? styles.choiceSelected : ''}`} aria-pressed={supportStyle === value} onClick={() => setSupportStyle(value)}><span className={styles.choiceIcon}><ChoiceIcon name={value} /></span><strong>{label}</strong></button>)}</div></fieldset>
          <fieldset className={styles.checkInGroup}><legend>How should Study AI order your tasks?</legend><div className={`${styles.choiceRow} ${styles.orderOptions}`}>{[
            ['momentum', 'Start with an easier win'], ['deadline', 'Prioritize due dates'], ['balanced', 'Mix the effort level'], ['hardest', 'Tackle the hardest first'],
          ].map(([value, label]) => <button key={value} type="button" data-choice={value} className={`${styles.checkInChoice} ${reorderPreference === value ? styles.choiceSelected : ''}`} aria-pressed={reorderPreference === value} onClick={() => setReorderPreference(value)}><span className={styles.choiceIcon}><ChoiceIcon name={value} /></span><strong>{label}</strong></button>)}</div></fieldset>
        </div>
        {listError && <p className={styles.error} role="alert">{listError}</p>}
        <div className={styles.checkInActions}><button type="button" className={styles.cancelCheckIn} onClick={() => setShowListCheckIn(false)} disabled={listAnalyzing}>Cancel</button><button type="button" className={styles.saveButton} onClick={analyzeTaskList} disabled={listAnalyzing || !studentMood || !energyLevel || !supportStyle || !reorderPreference}>{listAnalyzing ? <><span className={styles.spinner} />Analyzing your list…</> : 'Get my suggested order'}</button></div>
      </section>
    </div>}
    {showRecommendationModal && <div className={styles.modalBackdrop} onMouseDown={event => { if (event.target === event.currentTarget) closeRecommendation(); }}>
      <section className={`${styles.panel} ${styles.recommendationModal}`} role="dialog" aria-modal="true" aria-labelledby="suggestion-title">
        <div className={styles.checkInHeader}><div><span className={styles.eyebrow}>{listAnalysis ? 'STUDY AI RECOMMENDATION' : 'APPLIED AI RECOMMENDATION'}</span><h2 id="suggestion-title">{listAnalysis ? 'Suggested task order' : 'Why this task order?'}</h2><p>{listAnalysis ? 'Review the order and the reason for each step before applying it.' : 'Here is the suggestion you applied, with Study AI’s reasoning.'}</p></div><button type="button" className={styles.modalClose} onClick={closeRecommendation} disabled={listApplying} aria-label="Close suggestion">×</button></div>
        {listError && <p className={styles.error} role="alert">{listError}</p>}
        {(listAnalysis || lastAppliedListAnalysis) && <div className={styles.recommendationContent}>
          <p className={styles.recommendationSummary}>{(listAnalysis || lastAppliedListAnalysis).summary}</p>
          <ol>{(listAnalysis || lastAppliedListAnalysis).orderedTasks.map((item, index) => <li key={`${item.id}-${index}`}><span>{index + 1}</span><div><strong>{item.title || tasks.find(task => task.id === item.id)?.text || 'Task'}</strong><small>{item.reason}</small></div></li>)}</ol>
        </div>}
        <div className={styles.checkInActions}>{listAnalysis ? <><button type="button" className={styles.cancelCheckIn} onClick={closeRecommendation} disabled={listApplying}>Keep current order</button><button type="button" className={styles.saveButton} onClick={applySuggestedOrder} disabled={listApplying}>{listApplying ? 'Applying order…' : 'Apply suggested order'}</button></> : <button type="button" className={styles.saveButton} onClick={closeRecommendation}>Close</button>}</div>
      </section>
    </div>}
  </section>;
}
