"use client";

import { useEffect, useRef, useState } from 'react';
import styles from './MoodTaskRecommendation.module.css';

const MOOD_CONTEXT = {
  Stressed: { label: 'Stressed', mood: 'stressed', energy: 'low', support: 'small-steps', preference: 'momentum' },
  Distracted: { label: 'Distracted', mood: 'distracted', energy: 'steady', support: 'clear-structure', preference: 'momentum' },
  Engaged: { label: 'Focused', mood: 'focused', energy: 'steady', support: 'clear-structure', preference: 'hardest' },
  Motivated: { label: 'Energy', mood: 'energized', energy: 'high', support: 'short-sessions', preference: 'hardest' },
};

export default function MoodTaskRecommendation({ mood, tasks, onApply, onClose }) {
  const context = MOOD_CONTEXT[mood];
  const dialogRef = useRef(null);
  const requestRef = useRef(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(6);
  const activeTasks = tasks.filter(task => !task.completed);
  const pageCount = Math.max(1, Math.ceil((analysis?.orderedTasks.length || 0) / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * pageSize;

  useEffect(() => {
    const fit = () => {
      setPageSize(window.innerWidth < 700 ? (window.innerHeight < 720 ? 1 : 2) : window.innerHeight < 800 ? 4 : 6);
      setPage(0);
    };
    const frame = requestAnimationFrame(fit);
    window.addEventListener('resize', fit);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', fit); };
  }, []);

  useEffect(() => {
    dialogRef.current?.showModal();
    let active = true;
    // Reuse the same request during React's development effect replay.
    if (!requestRef.current || retry) requestRef.current = fetch('/api/ai/study-assistant', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'task-list', message: `Suggest a practical task order based on my ${context.label} mood check-in. Explain each position using effort, deadlines, and task details.`, studentMood: context.mood, energyLevel: context.energy, supportStyle: context.support, reorderPreference: context.preference, taskIds: tasks.map(task => task.id) }),
    }).then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not review your tasks.'); return result.analysis; });
    requestRef.current.then(result => { if (active) { setAnalysis(result); setError(''); } }).catch(requestError => { if (active) setError(requestError.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [context, tasks, retry]);

  async function apply() {
    setApplying(true); setError('');
    try { await onApply(analysis.orderedTasks.map(task => task.id), tasks); onClose(); }
    catch (requestError) { setError(requestError.message); }
    finally { setApplying(false); }
  }

  return <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="mood-task-order-title" onCancel={event => { if (applying) event.preventDefault(); }} onClose={onClose}>
    <div className={styles.content}>
      <header><div><span>MOOD CHECK-IN · {context.label}</span><h2 id="mood-task-order-title">A task order for your current pace</h2><p>Your timer rhythm is applied. Review the suggested task order below.</p></div><button type="button" onClick={onClose} disabled={applying} aria-label="Close task recommendation">×</button></header>
      {loading ? <p role="status" className={styles.loading}>Study AI is reviewing your mood, task details, and deadlines…</p> : analysis && <>
        <p className={styles.summary}>{analysis.summary}</p>
        <ol start={pageStart + 1}>{analysis.orderedTasks.slice(pageStart, pageStart + pageSize).map((item, index) => {
          const task = activeTasks.find(task => task.id === item.id);
          return <li key={item.id}><span className={styles.number}>{pageStart + index + 1}</span><div><h3>{task?.text || 'Task'}</h3><small>{task?.priority || 'medium'} effort{task?.deadline ? ` · Due ${new Date(task.deadline).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })}` : ''}</small><p>{item.reason}</p></div></li>;
        })}</ol>
        {pageCount > 1 && <nav className={styles.pagination} aria-label="Task recommendation pages"><button type="button" disabled={currentPage === 0} onClick={() => setPage(value => value - 1)}>Previous</button><span aria-live="polite">Tasks {pageStart + 1}–{Math.min(pageStart + pageSize, analysis.orderedTasks.length)} of {analysis.orderedTasks.length}</span><button type="button" disabled={currentPage === pageCount - 1} onClick={() => setPage(value => value + 1)}>Next</button></nav>}
      </>}
      {error && <p className={styles.error} role="alert">{error} {!analysis && <button type="button" onClick={() => { setLoading(true); setError(''); setRetry(value => value + 1); }}>Retry analysis</button>}</p>}
      <footer><button type="button" disabled={applying} onClick={onClose}>Keep current order</button><button type="button" className={styles.apply} disabled={loading || applying || !analysis} onClick={apply}>{applying ? 'Saving order…' : 'Apply suggested order'}</button></footer>
    </div>
  </dialog>;
}
