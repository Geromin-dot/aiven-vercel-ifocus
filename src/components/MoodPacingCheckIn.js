"use client";

import { useState } from 'react';
import styles from './MoodPacingCheckIn.module.css';

const MOODS = [
  {
    state: 'Stressed',
    label: 'Stressed',
    detail: 'Feeling overloaded',
    work: 12,
    rest: 3,
    taskOrder: 'Start with low-effort tasks',
    face: 'stressed',
    color: 'rose',
  },
  {
    state: 'Distracted',
    label: 'Distracted',
    detail: 'Hard to settle in',
    work: 25,
    rest: 5,
    taskOrder: 'Start with a manageable task',
    face: 'distracted',
    color: 'blue',
  },
  {
    state: 'Engaged',
    label: 'Focused',
    detail: 'Ready to study',
    work: 35,
    rest: 10,
    taskOrder: 'Tackle high-effort tasks first',
    face: 'focused',
    color: 'green',
  },
  {
    state: 'Motivated',
    label: 'Energy',
    detail: 'Ready for a challenge',
    work: 50,
    rest: 10,
    taskOrder: 'Use your energy on high-effort tasks first',
    face: 'energy',
    color: 'amber',
  },
];

export function MoodIcon({ mood }) {
  const gradientId = `mood-${mood.face}`;
  return (
    <svg className={`${styles.moodArt} ${styles[mood.face]}`} viewBox="0 0 72 72" role="img" aria-label={`${mood.label} mood icon`}>
      <defs>
        {mood.face === 'stressed' && <linearGradient id={gradientId} x1="0" y1="0" x2=".8" y2="1"><stop stopColor="#ffaaa0"/><stop offset=".55" stopColor="#f27673"/><stop offset="1" stopColor="#d94f59"/></linearGradient>}
        {mood.face === 'distracted' && <linearGradient id={gradientId} x1="0" y1="0" x2=".85" y2="1"><stop stopColor="#a8d9ff"/><stop offset=".58" stopColor="#72b6f1"/><stop offset="1" stopColor="#4386cc"/></linearGradient>}
        {mood.face === 'focused' && <linearGradient id={gradientId} x1="0" y1="0" x2=".85" y2="1"><stop stopColor="#b9efb4"/><stop offset=".55" stopColor="#7ecb83"/><stop offset="1" stopColor="#49a45d"/></linearGradient>}
        {mood.face === 'energy' && <linearGradient id={gradientId} x1="0" y1="0" x2=".85" y2="1"><stop stopColor="#ffe3a0"/><stop offset=".56" stopColor="#ffc44d"/><stop offset="1" stopColor="#ed9b2e"/></linearGradient>}
        <radialGradient id={`${gradientId}-shine`} cx=".28" cy=".2" r=".8"><stop stopColor="#fff" stopOpacity=".32"/><stop offset=".6" stopColor="#fff" stopOpacity=".03"/><stop offset="1" stopColor="#15251c" stopOpacity=".16"/></radialGradient>
      </defs>
      <ellipse cx="36" cy="62" rx="19" ry="4" fill="#20352b" opacity=".13" />
      {mood.face === 'energy' && <g className={styles.energyRays} stroke="#e4a338" strokeWidth="3" strokeLinecap="round"><path d="M36 3v5M12 13l4 4M60 13l-4 4M7 38h6M59 38h6"/></g>}
      <g className={styles.faceBody}>
        <circle cx="36" cy="35" r="27" fill="#20352b" opacity=".16" transform="translate(0 2)" />
        <circle cx="36" cy="34" r="27" fill={`url(#${gradientId})`} stroke="#fff" strokeOpacity=".64" strokeWidth="2" />
        <circle cx="36" cy="34" r="27" fill={`url(#${gradientId}-shine)`} />
        <ellipse cx="25" cy="16" rx="9" ry="3.2" fill="#fff" opacity=".2" transform="rotate(-25 25 16)" />
        {mood.face === 'stressed' && <>
          <path d="m21 28 7 2m-7-2 5-4m25 4-7 2m7-2-5-4" fill="none" stroke="#713e48" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M25 34v2m22-2v2" stroke="#673944" strokeWidth="4" strokeLinecap="round"/>
          <path d="M25 47q11-10 22 0" fill="none" stroke="#713e48" strokeWidth="3.4" strokeLinecap="round"/>
          <path className={styles.stressLines} d="m14 20-4-3m48 3 4-3" stroke="#c94d58" strokeWidth="2.6" strokeLinecap="round"/>
          <path d="M54 22c0 3-3 5-3 7a3 3 0 0 0 6 0c0-2-3-4-3-7Z" fill="#d9f4ff" stroke="#83c8e8" strokeWidth="1.3"/>
        </>}
        {mood.face === 'distracted' && <>
          <path d="m22 29 6-1m16 1 6 1" stroke="#38577a" strokeWidth="2.5" strokeLinecap="round"/>
          <ellipse cx="26" cy="35" rx="3.2" ry="4.2" fill="#fff"/><ellipse cx="46" cy="35" rx="3.2" ry="4.2" fill="#fff"/>
          <circle cx="28" cy="34" r="1.7" fill="#263f5a"/><circle cx="48" cy="34" r="1.7" fill="#263f5a"/>
          <path d="M30 47q6-6 12 0" fill="none" stroke="#38577a" strokeWidth="2.7" strokeLinecap="round"/>
        </>}
        {mood.face === 'focused' && <>
          <path d="M21 31q5-5 10 0m10 0q5-5 10 0" fill="none" stroke="#315843" strokeWidth="2.5" strokeLinecap="round"/>
          <path d="M23 35q3 4 6 0m14 0q3 4 6 0" fill="none" stroke="#315843" strokeWidth="2.6" strokeLinecap="round"/>
          <path d="M28 45q8 8 16 0" fill="none" stroke="#315843" strokeWidth="2.8" strokeLinecap="round"/>
        </>}
        {mood.face === 'energy' && <>
          <path d="M21 32q5-6 10 0m10 0q5-6 10 0" fill="none" stroke="#805321" strokeWidth="2.8" strokeLinecap="round"/>
          <path d="M21 38q4 4 8 0m14 0q4 4 8 0" fill="none" stroke="#805321" strokeWidth="2.4" strokeLinecap="round"/>
          <path d="M25 45q11 14 22 0" fill="none" stroke="#805321" strokeWidth="3" strokeLinecap="round"/>
        </>}
      </g>
      {mood.face === 'distracted' && <g className={styles.questionBubble} filter="drop-shadow(0 2px 2px #24466435)"><circle cx="56" cy="14" r="10.5" fill="#fff" stroke="#d6e9f8" strokeWidth="2"/><path d="M53 11a3.2 3.2 0 1 1 5.3 2.4c-1.1.9-2.1 1.4-2.1 3" fill="none" stroke="#3979b5" strokeWidth="2.2" strokeLinecap="round"/><circle cx="56.2" cy="19.1" r="1.1" fill="#3979b5"/></g>}
    </svg>
  );
}

export default function MoodPacingCheckIn({ onApply }) {
  const [selectedMood, setSelectedMood] = useState(null);
  const [appliedMood, setAppliedMood] = useState(null);
  const [savingMood, setSavingMood] = useState(false);
  const [saveError, setSaveError] = useState('');

  const selectMood = (mood) => {
    setSelectedMood(mood);
    setAppliedMood(null);
  };

  const applyRhythm = async () => {
    if (!selectedMood || savingMood) return;
    onApply(selectedMood);
    setAppliedMood(selectedMood.state);
    setSavingMood(true);
    setSaveError('');
    try {
      const response = await fetch('/api/mood-check-ins', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mood: selectedMood.state }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      window.dispatchEvent(new Event('ifocus_mood_updated'));
    } catch (error) { setSaveError(error.message); }
    finally { setSavingMood(false); }
  };

  return (
    <section className={styles.checkIn} aria-label="Mood and focus rhythm">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Mood check-in</p>
          <h3>How are you feeling?</h3>
        </div>
        <span className={styles.sessionMark}>Adaptive Pomodoro</span>
      </div>
      <div className={styles.moodGrid} role="group" aria-label="Choose how you feel">
        {MOODS.map((mood) => (
          <button
            className={`${styles.moodOption} ${selectedMood?.state === mood.state ? styles.selected : ''}`}
            type="button"
            key={mood.state}
            onClick={() => selectMood(mood)}
            aria-pressed={selectedMood?.state === mood.state}
            data-face={mood.face}
          >
            <span className={styles.iconStage}><MoodIcon mood={mood} /></span>
            <span className={styles.moodText}><strong>{mood.label}</strong><small>{mood.work} / {mood.rest} min rhythm</small></span>
          </button>
        ))}
      </div>
      <div className={styles.recommendation} aria-live="polite">
        <div className={styles.recommendationIcon} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
        </div>
        <div className={styles.recommendationCopy}>
          <span>Suggested Pomodoro rhythm</span>
          {selectedMood ? <><strong>{selectedMood.work} min focus <i /> {selectedMood.rest} min break</strong><small>{selectedMood.detail}. You can adjust this anytime.</small><small className={styles.taskOrderHint}>Task order · {selectedMood.taskOrder}</small></> : <small>Choose a mood to see a focus and break recommendation.</small>}
        </div>
        <button className={styles.applyButton} type="button" onClick={applyRhythm} disabled={!selectedMood || savingMood}>
          {savingMood ? 'Saving…' : appliedMood === selectedMood?.state ? 'Applied' : 'Apply'}
        </button>
      </div>
      {saveError && <p role="alert" style={{ fontSize: '.73rem', color: '#9e3d34', marginTop: '.5rem' }}>{saveError} <button type="button" onClick={applyRhythm} disabled={savingMood}>Retry</button></p>}
    </section>
  );
}
