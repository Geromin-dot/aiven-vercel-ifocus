"use client";

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MOOD_LABELS } from '@/lib/weeklyMood';
import { getMoodDemo, MOOD_DEMO_SCENARIOS } from '@/lib/weeklyMoodDemo';
import demoDataset from '@/data/weekly-mood-demo.json';
import styles from './WeeklyMoodCoach.module.css';

export default function WeeklyMoodCoach() {
  const [savedData, setData] = useState(null);
  const [dataset, setDataset] = useState('real');
  const [demoReviews, setDemoReviews] = useState({});
  const [popupView, setPopupView] = useState('review');
  const popupRef = useRef(null);
  const demo = dataset === 'real' ? null : getMoodDemo(dataset);
  const data = demo ? { ...demo, review: demoReviews[dataset] || null } : savedData;
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/mood-check-ins', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData(result); setError('');
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
    window.addEventListener('focus', load);
    window.addEventListener('ifocus_mood_updated', load);
    return () => { window.removeEventListener('focus', load); window.removeEventListener('ifocus_mood_updated', load); };
  }, [load]);

  async function generate() {
    setGenerating(true); setError('');
    try {
      const response = await fetch('/api/ai/weekly-coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(demo ? { demoScenario: dataset } : {}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (demo) setDemoReviews(previous => ({ ...previous, [dataset]: result }));
      else await load();
      setPopupView('review');
      popupRef.current?.showModal();
    } catch (requestError) { setError(requestError.message); }
    finally { setGenerating(false); }
  }
  const entries = data?.entries || [];
  const review = data?.review;
  const stale = review && review.lastEntryId !== entries.at(-1)?.id;
  const recordedDays = new Set(entries.map(entry => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(entry.createdAt)))).size;

  function showPopup(view) { setPopupView(view); popupRef.current?.showModal(); }
  function downloadDataset() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(demoDataset, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'ifocus-synthetic-mood-test-dataset.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <section className={`coach-card coach-card-journal ${styles.card}`} aria-labelledby="weekly-coach-title">
    <header className={styles.header}><div><span className={styles.eyebrow}>YOUR WEEK IN FOCUS</span><h3 id="weekly-coach-title">Weekly Coach Recommendations</h3><p>Suggestions based on your mood check-ins this week.</p></div><span className={styles.badge}>{entries.length} check-ins</span></header>
    <div className={styles.body}>
      <label className={styles.datasetSelect}>Data source<select value={dataset} disabled={generating} onChange={event => { setDataset(event.target.value); setError(''); }}><option value="real">My saved check-ins</option>{MOOD_DEMO_SCENARIOS.map(item => <option key={item.id} value={item.id}>Sample: {item.label}</option>)}</select></label>
      {demo && <p className={styles.demoLabel}>Synthetic sample data · testing only</p>}
      {loading && !demo ? <p>Loading your week…</p> : data && <>
        <div className={styles.weekLabel}>Week of {new Date(`${data.weekStart}T12:00:00+08:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })} · PHT</div>
        <div className={styles.week} aria-label="Mood check-ins by day">{Array.from({ length: 7 }, (_, index) => {
          const date = new Date(Date.parse(`${data.weekStart}T00:00:00+08:00`) + index * 86400000);
          const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(date);
          const dayEntries = entries.filter(entry => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(entry.createdAt)) === key);
          return <div key={key}><span>{date.toLocaleDateString('en-PH', { weekday: 'short', timeZone: 'Asia/Manila' })}</span><div className={styles.dots}>{dayEntries.length ? dayEntries.slice(-3).map(entry => <i key={entry.id} className={styles[entry.mood]} title={MOOD_LABELS[entry.mood]} />) : <i className={styles.noMood} title="No check-in recorded" />}</div><small>{dayEntries.length || '—'}</small></div>;
        })}</div>
        <div className={styles.legend}>{Object.entries(MOOD_LABELS).map(([mood, label]) => <span key={mood}><i className={styles[mood]} />{label}</span>)}</div>
        {entries.length === 0 ? <div className={styles.empty}><h4>Start with a mood check-in</h4><p>Choose a mood on Home and press Apply, or select a sample dataset to try the review.</p></div> : <p className={styles.note}>{recordedDays} recorded {recordedDays === 1 ? 'day' : 'days'}.{recordedDays < 3 ? ' Limited coverage—no weekly trend is assumed.' : ''}</p>}
        {stale && <p className={styles.note}>New check-ins are available. Update your recommendations to include them.</p>}
        {review ? <div className={`${styles.summary} ${styles.preview}`}><h4>{demo ? 'Sample review ready' : 'Your weekly overview'}</h4><p>{review.summary}</p><small>Open the full review for all 3 recommendations.</small></div> : entries.length > 0 && <div className={styles.empty}><h4>Ready for a weekly review</h4><p>Study pacing, task order, and break suggestions will open in a popup.</p></div>}
      </>}
      {error && <p role="alert" className={styles.error}>{error} {!data && <button type="button" onClick={load}>Retry</button>}</p>}
    </div>
    <footer>
      {review && <button type="button" onClick={() => showPopup('review')}>View recommendations</button>}
      {(!review || stale) && <button type="button" disabled={(loading && !demo) || generating || !entries.length} onClick={generate}>{generating ? 'Reviewing your week…' : review ? 'Update recommendations' : demo ? 'Generate sample review' : 'Get weekly recommendations'}</button>}
      <div className={styles.footerLinks}><button type="button" disabled={!data} onClick={() => showPopup('data')}>View check-in data</button><Link href="/dashboard">Mood check-in on Home</Link></div>
    </footer>
    <dialog ref={popupRef} className={styles.popup} aria-labelledby="weekly-mood-popup-title">
      <div className={styles.popupContent}>
        <header className={styles.popupHeader}><div><span className={styles.eyebrow}>{demo ? 'SYNTHETIC TEST DATA' : 'YOUR RECORDED CHECK-INS'}</span><h2 id="weekly-mood-popup-title">{popupView === 'review' ? 'Weekly Coach Recommendations' : 'Weekly check-in dataset'}</h2></div><button type="button" aria-label="Close weekly review" onClick={() => popupRef.current?.close()}>×</button></header>
        {demo && <p className={styles.demoLabel}>Fictional records for functional testing. These do not change your saved mood history and are not clinical validation or model training data.</p>}
        {popupView === 'review' && review && <><div className={styles.summary}><h4>{demo ? 'Sample overview' : 'Your weekly overview'}</h4><p>{review.summary}</p><small>Based on {review.checkInCount} check-ins across {review.recordedDays} recorded days.</small></div><div className={styles.recommendations}>{review.recommendations.map((item, index) => <article key={index}><span className={styles.number}>{index + 1}</span><div><h4>{item.title}</h4><p>{item.action}</p><small>{item.reason}</small></div></article>)}</div></>}
        {popupView === 'data' && <>
          <p className={styles.note}>{demo ? demo.expected : 'Only mood selections you saved by pressing Apply are included.'}</p>
          {demo && <button className={styles.download} type="button" onClick={downloadDataset}>Download all sample scenarios (JSON)</button>}
          <div className={styles.datasetTable}><table><thead><tr><th>Date · PHT</th><th>Time</th><th>Mood</th></tr></thead><tbody>{entries.map(entry => <tr key={entry.id}><td>{new Date(entry.createdAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })}</td><td>{new Date(entry.createdAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Manila' })}</td><td>{MOOD_LABELS[entry.mood]}</td></tr>)}</tbody></table>{!entries.length && <p>No check-ins recorded.</p>}</div>
        </>}
        <p className={styles.note}>These suggestions support study planning. They do not assess or diagnose mental health.</p>
      </div>
    </dialog>
  </section>;
}
