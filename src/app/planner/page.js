"use client";

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './Planner.module.css';

const STUDY_SETTINGS_KEY = 'ifocus-study-schedule-preferences-v1';
const PLANNER_TIME_ZONE = 'Asia/Manila';
const DEFAULT_STUDY_SETTINGS = {
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  availableFrom: '16:00',
  availableUntil: '20:00',
  sessionMinutes: 45,
  breakMinutes: 10,
};

function localDateKey(date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: PLANNER_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function calendarDate(dateKey) {
  return new Date(`${dateKey}T12:00:00.000Z`);
}

function minutesOfDay(value) {
  const match = typeof value === 'string' && value.match(/^(\d{2}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}

function clockLabel(totalMinutes) {
  const safeMinutes = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  if (safeMinutes === 0) return '12:00 AM';
  const rawHours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  const hours = rawHours % 12 || 12;
  const period = rawHours >= 12 ? 'PM' : 'AM';
  return `${hours}:${String(minutes).padStart(2, '0')} ${period}`;
}

function clockValue(totalMinutes) {
  const safeMinutes = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function addDays(date, amount) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + amount, 12));
}

export default function PlannerPage() {
  const [dailyMinutes, setDailyMinutes] = useState(60);
  const [plan, setPlan] = useState(null);
  const [planStartDate, setPlanStartDate] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => localDateKey(new Date()));
  const [monthOffset, setMonthOffset] = useState(0);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [draggingItem, setDraggingItem] = useState(null);
  const [selectedPlannerTaskIds, setSelectedPlannerTaskIds] = useState([]);
  const [selectedPlannerEventIds, setSelectedPlannerEventIds] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [events, setEvents] = useState([]);
  const [dropTargetDate, setDropTargetDate] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventListDate, setEventListDate] = useState('');
  const eventListRef = useRef(null);
  const [eventPriority, setEventPriority] = useState('medium');
  const [savingEvent, setSavingEvent] = useState(false);
  const [studySettings, setStudySettings] = useState(DEFAULT_STUDY_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [calendarView, setCalendarView] = useState('month');
  const [calendarMotionKey, setCalendarMotionKey] = useState(0);
  const [selectedStudyBlockKey, setSelectedStudyBlockKey] = useState('');
  const [timeDraft, setTimeDraft] = useState('');
  const [savingSessionTime, setSavingSessionTime] = useState(false);
  const blockDetailsRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/todos').then(response => response.ok ? response.json() : []),
      fetch('/api/calendar-events').then(response => response.ok ? response.json() : []),
      fetch('/api/study-plans/latest').then(response => response.ok ? response.json() : null),
    ]).then(([todoData, eventData, savedPlan]) => {
      if (!active) return;
      if (Array.isArray(todoData)) setTasks(todoData);
      if (Array.isArray(eventData)) setEvents(eventData);
      if (savedPlan?.id && Array.isArray(savedPlan.days)) {
        setPlan(savedPlan);
        setPlanStartDate(savedPlan.startDate || localDateKey(new Date()));
        if (Array.isArray(savedPlan.selectedTaskIds)) setSelectedPlannerTaskIds(savedPlan.selectedTaskIds);
        if (Array.isArray(savedPlan.selectedEventIds)) setSelectedPlannerEventIds(savedPlan.selectedEventIds.filter(id => eventData.some(item => item.id === id && new Date(item.date).toISOString().slice(0, 10) > localDateKey(new Date()))));
        if (savedPlan.days[0] && savedPlan.startDate) setSelectedDate(localDateKey(addDays(calendarDate(savedPlan.startDate), savedPlan.days[0].dayOffset || 0)));
        setCalendarView('week');
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STUDY_SETTINGS_KEY) || 'null');
      if (saved && Array.isArray(saved.days) && saved.days.length) setStudySettings({
        days: saved.days,
        availableFrom: saved.availableFrom || DEFAULT_STUDY_SETTINGS.availableFrom,
        availableUntil: saved.availableUntil || DEFAULT_STUDY_SETTINGS.availableUntil,
        sessionMinutes: saved.sessionMinutes || DEFAULT_STUDY_SETTINGS.sessionMinutes,
        breakMinutes: saved.breakMinutes || DEFAULT_STUDY_SETTINGS.breakMinutes,
      });
    } catch {}
    setSettingsLoaded(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (settingsLoaded) localStorage.setItem(STUDY_SETTINGS_KEY, JSON.stringify(studySettings));
  }, [studySettings, settingsLoaded]);
  const todayKey = localDateKey(new Date());
  const todayDate = useMemo(() => calendarDate(todayKey), [todayKey]);
  const displayedMonth = useMemo(() => new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + monthOffset, 1, 12)), [monthOffset, todayDate]);
  const monthDays = useMemo(() => {
    const first = new Date(Date.UTC(displayedMonth.getUTCFullYear(), displayedMonth.getUTCMonth(), 1, 12));
    const gridStart = addDays(first, -first.getDay());
    return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
  }, [displayedMonth]);
  const chartStart = minutesOfDay(studySettings.availableFrom);
  const chartEnd = Math.max(chartStart + 60, minutesOfDay(studySettings.availableUntil));
  const chartDuration = chartEnd - chartStart;
  const chartHeight = Math.max(300, chartDuration * 1.5);
  const timeTicks = Array.from({ length: Math.floor(chartDuration / 60) + 1 }, (_, index) => chartStart + index * 60);
  const chartGridTicks = Array.from({ length: Math.floor(chartDuration / 30) + 1 }, (_, index) => chartStart + index * 30);

  const scheduledTasks = useMemo(() => {
    if (!plan || !planStartDate) return [];
    return plan.days.flatMap((day, dayIndex) => {
      const date = addDays(calendarDate(planStartDate), Number.isInteger(day.dayOffset) ? day.dayOffset : dayIndex);
      const dateKey = localDateKey(date);
      return day.tasks.map((task, taskIndex) => ({
        ...task,
        sourceTaskText: tasks.find(item => item.id === task.taskId)?.text || events.find(item => item.id === task.taskId)?.title || '',
        sourceTaskDetails: tasks.find(item => item.id === task.taskId)?.details || events.find(item => item.id === task.taskId)?.details || '',
        date,
        dateKey,
        dayLabel: day.label,
        dayFocus: day.focus,
        startTime: task.startTime || '',
        key: task.sessionId || `${dayIndex}-${taskIndex}`,
      }));
    });
  }, [plan, planStartDate, tasks, events]);

  const completedSessionIds = Array.isArray(plan?.completedSessionIds) ? plan.completedSessionIds : [];
  const legacySavedKeys = Array.isArray(plan?.savedTaskKeys) ? plan.savedTaskKeys : [];
  const isSessionComplete = task => completedSessionIds.includes(task.key) || legacySavedKeys.includes(task.key);
  const activeStudySessions = scheduledTasks.filter(task => !isSessionComplete(task));
  const selectedStudyBlock = activeStudySessions.find(task => task.key === selectedStudyBlockKey && task.dateKey === selectedDate) || null;
  const selectedSourceTask = selectedStudyBlock ? tasks.find(task => task.id === selectedStudyBlock.taskId) : null;
  const selectedSourceEvent = selectedStudyBlock ? events.find(item => item.id === selectedStudyBlock.taskId) : null;
  const selectedTimeChoices = selectedStudyBlock ? (() => {
    const latestStart = Math.max(chartStart, chartEnd - selectedStudyBlock.minutes);
    const times = Array.from({ length: Math.floor((latestStart - chartStart) / 5) + 1 }, (_, index) => clockValue(chartStart + index * 5));
    if (timeDraft && !times.includes(timeDraft)) times.push(timeDraft);
    return times.sort((left, right) => minutesOfDay(left) - minutesOfDay(right));
  })() : [];

  useEffect(() => {
    if (selectedStudyBlock) blockDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedStudyBlockKey, selectedStudyBlock]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setTimeDraft(selectedStudyBlock?.startTime || ''));
    return () => cancelAnimationFrame(frame);
  }, [selectedStudyBlockKey, selectedStudyBlock?.startTime]);

  async function createPlan(event) {
    event.preventDefault();
    if ((!selectedPlannerTaskIds.length && !selectedPlannerEventIds.length) || loading) return;
    if (studySettings.availableUntil <= studySettings.availableFrom) {
      setError('Choose an end time that is later than your available start time.');
      return;
    }
    setLoading(true); setError(''); setNotice(''); setSelectedStudyBlockKey('');
    try {
      const startDate = localDateKey(new Date());
      const selectedRecords = tasks.filter(task => selectedPlannerTaskIds.includes(task.id));
      const selectedEvents = events.filter(item => selectedPlannerEventIds.includes(item.id));
      const today = calendarDate(startDate);
      const futureDeadlineOffsets = [
        ...selectedRecords.map(task => task.deadline ? Math.floor((calendarDate(new Date(task.deadline).toISOString().slice(0, 10)) - today) / 86400000) : null),
        ...selectedEvents.map(item => Math.floor((calendarDate(new Date(item.date).toISOString().slice(0, 10)) - today) / 86400000)),
      ].filter(offset => Number.isInteger(offset) && offset >= 1);
      const horizon = Math.max(0, Math.min(90, futureDeadlineOffsets.length ? Math.max(...futureDeadlineOffsets) - 1 : 6));
      const availableDates = Array.from({ length: horizon + 1 }, (_, offset) => {
        const date = addDays(today, offset);
        const day = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: PLANNER_TIME_ZONE }).format(date);
        return studySettings.days.includes(day) ? { date: localDateKey(date), day, offset } : null;
      }).filter(Boolean);
      if (!availableDates.length) throw new Error('There are no available study days before the selected task deadlines. Update your available days or deadline dates.');
      const response = await fetch('/api/ai/study-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'planner', message: 'Create a study schedule covering the selected tasks and preparing for the selected calendar events before their dates.', taskIds: selectedPlannerTaskIds, eventIds: selectedPlannerEventIds, dailyMinutes: Number(dailyMinutes), startDate, preferences: studySettings, availableDates }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create the study schedule.');
      setPlanStartDate(startDate);
      setSelectedDate(startDate);
      setMonthOffset(0);
      setCalendarView('week');
      setPlan({ ...data, completedSessionIds: [], savedTaskKeys: [] });
      setNotice('Your AI study plan is on the calendar. Select a day to review its study blocks.');
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }

  async function completeStudySession(task) {
    if (!plan?.id || isSessionComplete(task)) return;
    const previousPlan = plan;
    const nextCompleted = [...new Set([...completedSessionIds, task.key])];
    const remaining = activeStudySessions.length;
    const nextPlan = { ...plan, completedSessionIds: nextCompleted };
    setPlan(nextPlan);
    if (selectedStudyBlockKey === task.key) setSelectedStudyBlockKey('');
    setError(''); setNotice('Study session marked done.');
    try {
      const response = await fetch(`/api/study-plans/${plan.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: nextPlan }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Could not save this completed session.');
      if (remaining === 1) setCompletionModalOpen(true);
    } catch (completeError) {
      setPlan(previousPlan);
      setError(completeError.message);
      setNotice('');
    }
  }

  async function addCalendarEvent(event) {
    event.preventDefault();
    if (!eventTitle.trim() || !selectedDate || savingEvent) return;
    setSavingEvent(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/calendar-events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: eventTitle.trim(), description: eventDescription.trim(), date: selectedDate, priority: eventPriority }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not add this calendar event.');
      setEvents(current => [...current, data]);
      setEventTitle(''); setEventDescription(''); setEventPriority('medium');
      setNotice('Event added to your calendar.');
    } catch (requestError) { setError(requestError.message); }
    finally { setSavingEvent(false); }
  }

  function changeMonth(amount) {
    const nextOffset = monthOffset + amount;
    const firstOfMonth = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + nextOffset, 1, 12));
    setMonthOffset(nextOffset);
    setSelectedDate(localDateKey(firstOfMonth));
    setCalendarMotionKey(key => key + 1);
  }

  function switchCalendarView(nextView) {
    if (nextView === calendarView) return;
    setCalendarView(nextView);
    setCalendarMotionKey(key => key + 1);
  }

  function toggleStudyDay(day) {
    setStudySettings(current => {
      const days = current.days.includes(day) ? current.days.filter(item => item !== day) : [...current.days, day];
      return days.length ? { ...current, days } : current;
    });
  }

  function togglePlannerTask(taskId) {
    setSelectedPlannerTaskIds(current => current.includes(taskId) ? current.filter(id => id !== taskId) : [...current, taskId]);
  }

  function togglePlannerEvent(eventId) {
    setSelectedPlannerEventIds(current => current.includes(eventId) ? current.filter(id => id !== eventId) : [...current, eventId]);
  }

  function dragStart(event, type, id, label) {
    setDraggingItem({ type, id, label });
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-ifocus-calendar-item', JSON.stringify({ type, id, label }));
  }

  function dragEnd() { setDraggingItem(null); }

  async function removeDroppedItem(item) {
    setDraggingItem(null); setError(''); setNotice('');
    try {
      if (item.type === 'event') {
        const response = await fetch(`/api/calendar-events/${item.id}`, { method: 'DELETE' });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Could not delete this event.');
        setEvents(current => current.filter(entry => entry.id !== item.id));
        setSelectedPlannerEventIds(current => current.filter(id => id !== item.id));
        setNotice('Calendar event deleted.');
      } else if (item.type === 'task') {
        const response = await fetch(`/api/todos/${item.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deadline: null }) });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Could not remove this task deadline.');
        setTasks(current => current.map(entry => entry.id === item.id ? { ...entry, deadline: null } : entry));
        setNotice('Task deadline removed from the calendar.');
      } else if (item.type === 'plan' && plan?.id) {
        const nextPlan = { ...plan, days: plan.days.map(day => ({ ...day, tasks: day.tasks.filter(task => task.sessionId !== item.id) })).filter(day => day.tasks.length), completedSessionIds: completedSessionIds.filter(id => id !== item.id), savedTaskKeys: legacySavedKeys.filter(id => id !== item.id) };
        const response = await fetch(`/api/study-plans/${plan.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: nextPlan }) });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Could not delete this study session.');
        setPlan(nextPlan);
        if (selectedStudyBlockKey === item.id) setSelectedStudyBlockKey('');
        setNotice('Study session deleted from the plan.');
      }
    } catch (removeError) { setError(removeError.message || 'Could not remove this calendar item.'); }
  }

  async function movePlanBlock(key, targetDate, targetStartTime) {
    if (!plan?.id || !planStartDate) return;
    const dayIndex = plan.days.findIndex(day => day.tasks?.some(task => task.sessionId === key));
    const taskIndex = dayIndex < 0 ? -1 : plan.days[dayIndex].tasks.findIndex(task => task.sessionId === key);
    const sourceDay = plan.days[dayIndex];
    const sourceTask = sourceDay?.tasks?.[taskIndex];
    if (!sourceDay || !sourceTask) return;
    const oldStart = calendarDate(planStartDate);
    const target = calendarDate(targetDate);
    const earliest = new Date(Math.min(oldStart.getTime(), target.getTime(), ...plan.days.map(day => addDays(oldStart, day.dayOffset).getTime())));
    const newStartDate = localDateKey(earliest);
    const grouped = new Map();
    plan.days.forEach((day, index) => {
      const date = addDays(oldStart, day.dayOffset);
      const dateKey = localDateKey(date);
      const items = (day.tasks || []).filter((_, itemIndex) => index !== dayIndex || itemIndex !== taskIndex);
      if (items.length) grouped.set(dateKey, { ...(grouped.get(dateKey) || day), tasks: [...(grouped.get(dateKey)?.tasks || []), ...items] });
    });
    const targetKey = localDateKey(target);
    const destination = grouped.get(targetKey) || { label: new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: PLANNER_TIME_ZONE }).format(target), focus: sourceDay.focus || 'Study session', tasks: [] };
    const movedTask = targetStartTime ? { ...sourceTask, startTime: targetStartTime } : sourceTask;
    destination.tasks = [...destination.tasks, movedTask];
    grouped.set(targetKey, destination);
    const nextPlan = { ...plan, startDate: newStartDate, days: [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dateKey, day]) => ({ ...day, dayOffset: Math.round((calendarDate(dateKey) - earliest) / 86400000), label: new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric', timeZone: PLANNER_TIME_ZONE }).format(calendarDate(dateKey)) })) };
    const previousPlan = plan;
    setPlan(nextPlan); setPlanStartDate(newStartDate); setSelectedDate(targetKey); setSelectedStudyBlockKey('');
    const response = await fetch(`/api/study-plans/${plan.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: nextPlan }) });
    if (!response.ok) { const data = await response.json().catch(() => ({})); setPlan(previousPlan); setPlanStartDate(previousPlan.startDate || planStartDate); setError(data.error || 'Could not move this study block.'); return; }
    setNotice('Study block moved and saved.');
  }

  async function saveStudyBlockTime() {
    if (!plan?.id || !selectedStudyBlock || !timeDraft || savingSessionTime) return;
    const dayIndex = plan.days.findIndex(day => day.tasks?.some(task => task.sessionId === selectedStudyBlock.key));
    const taskIndex = dayIndex < 0 ? -1 : plan.days[dayIndex].tasks.findIndex(task => task.sessionId === selectedStudyBlock.key);
    if (dayIndex < 0 || taskIndex < 0) return;
    const previousPlan = plan;
    const days = plan.days.map((day, index) => index === dayIndex
      ? { ...day, tasks: day.tasks.map((task, itemIndex) => itemIndex === taskIndex ? { ...task, startTime: timeDraft } : task) }
      : day);
    const nextPlan = { ...plan, days };
    setPlan(nextPlan); setSavingSessionTime(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/study-plans/${plan.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: nextPlan }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Could not save this study time.');
      setNotice('Study session time updated.');
    } catch (saveError) {
      setPlan(previousPlan);
      setTimeDraft(selectedStudyBlock.startTime);
      setError(saveError.message);
    } finally { setSavingSessionTime(false); }
  }

  async function handleCalendarDrop(event, targetDate, targetStartTime = '') {
    event.preventDefault();
    setDraggingItem(null);
    setDropTargetDate('');
    try {
      const item = JSON.parse(event.dataTransfer.getData('application/x-ifocus-calendar-item') || 'null');
      if (!item?.type || !item?.id) return;
      if (item.type === 'plan') { await movePlanBlock(item.id, targetDate, targetStartTime); return; }
      if (item.type === 'event') {
        const response = await fetch(`/api/calendar-events/${item.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: targetDate }) });
        if (!response.ok) throw new Error((await response.json()).error || 'Could not move the event.');
        setEvents(current => current.map(entry => entry.id === item.id ? { ...entry, date: `${targetDate}T00:00:00.000Z` } : entry));
      } else if (item.type === 'task') {
        const response = await fetch(`/api/todos/${item.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deadline: targetDate }) });
        if (!response.ok) throw new Error((await response.json()).error || 'Could not move the task deadline.');
        setTasks(current => current.map(entry => entry.id === item.id ? { ...entry, deadline: `${targetDate}T00:00:00.000Z` } : entry));
      }
      setNotice('Calendar date updated.'); setError('');
    } catch (dropError) { setError(dropError.message || 'Could not move this calendar item.'); }
  }

  async function handleDeleteDrop(event) {
    event.preventDefault();
    let item = null;
    try { item = JSON.parse(event.dataTransfer.getData('application/x-ifocus-calendar-item') || 'null'); } catch {}
    if (item?.type && item?.id) await removeDroppedItem(item);
    else setDraggingItem(null);
  }

  const studyWeekDays = useMemo(() => {
    const selectedDay = calendarDate(selectedDate);
    const sunday = addDays(selectedDay, -selectedDay.getDay());
    return Array.from({ length: 7 }, (_, index) => addDays(sunday, index));
  }, [selectedDate]);

  function changeWeek(amount) {
    const current = calendarDate(selectedDate);
    setSelectedDate(localDateKey(addDays(current, amount * 7)));
    setCalendarMotionKey(key => key + 1);
  }

  const calendarEvents = [
    ...activeStudySessions.map(task => ({ ...task, source: 'plan' })),
    ...tasks.filter(task => task.deadline).map(task => ({ ...task, dateKey: new Date(task.deadline).toISOString().slice(0, 10), source: 'task', key: `todo-${task.id}` })),
    ...events.map(event => ({ ...event, text: event.title, dateKey: new Date(event.date).toISOString().slice(0, 10), source: 'event', key: `event-${event.id}` })),
  ];
  const selectedTasks = calendarEvents.filter(task => task.dateKey === selectedDate);
  const weeklyEventCount = Math.max(0, ...studyWeekDays.map(date => calendarEvents.filter(item => item.dateKey === localDateKey(date) && item.source !== 'plan').length));
  const allDayHeight = Math.max(112, Math.min(3, weeklyEventCount) * 48 + 20 + (weeklyEventCount > 3 ? 32 : 0));
  const popupEvents = calendarEvents.filter(item => item.dateKey === eventListDate && item.source !== 'plan');
  const openDayEvents = dateKey => { setEventListDate(dateKey); eventListRef.current?.showModal(); };

  return <section className={styles.page}>
    <header className={styles.heading}>
      <div><p className="ifocus-page-eyebrow">IFOCUS STUDY TOOLS</p><h1 className="ifocus-page-title">Study Schedule</h1><p className="ifocus-page-description">See your whole month, mark important dates, and keep study plans in view.</p></div>
      <Link className={styles.back} href="/assistant">Study Chat</Link>
    </header>

    <div className={styles.workspace}>
      <div className={styles.mainColumn}>
        <form className={`${styles.panel} ${styles.createPanel}`} onSubmit={createPlan}>
          <div className={styles.formIntro}><span className={styles.sectionKicker}>AI STUDY PLANNER</span><h2>Build a study plan</h2><p className={styles.copy}>Choose tasks and calendar events. Study AI will use their descriptions and dates to plan your study sessions.</p></div>
          <div className={styles.plannerTaskPicker}>
            <div className={styles.plannerTaskHeading}><label>Choose tasks and events</label><span>{selectedPlannerTaskIds.length + selectedPlannerEventIds.length} selected</span></div>
            {tasks.filter(task => !task.completed).length ? <div className={styles.plannerTaskChoices}>
              {tasks.filter(task => !task.completed).map(task => {
                const isSelected = selectedPlannerTaskIds.includes(task.id);
                return <button type="button" key={task.id} aria-pressed={isSelected} className={`${styles.plannerTaskChoice} ${isSelected ? styles.plannerTaskChoiceSelected : ''}`} onClick={() => togglePlannerTask(task.id)}>
                  <span className={styles.taskChoiceCheck} aria-hidden="true">{isSelected ? '✓' : ''}</span>
                  <span className={styles.taskChoiceText}><strong>{task.text}</strong><small>{task.details || 'No extra details'}{task.deadline ? ` · Due ${new Intl.DateTimeFormat('en', { month:'short', day:'numeric', timeZone: PLANNER_TIME_ZONE }).format(new Date(task.deadline))}` : ''}</small></span>
                  <span className={`${styles.taskChoicePriority} ${styles[`priority_${task.priority || 'medium'}`]}`}>{task.priority || 'medium'}</span>
                </button>;
              })}
            </div> : <p className={styles.noPlannerTasks}>No active tasks yet. You can select upcoming events below or add tasks on the <Link href="/tasks">Tasks page</Link>.</p>}
            {events.filter(item => new Date(item.date).toISOString().slice(0, 10) > todayKey).length > 0 && <>
              <div className={styles.plannerTaskHeading}><label>Upcoming calendar events</label></div>
              <div className={styles.plannerTaskChoices}>
                {events.filter(item => new Date(item.date).toISOString().slice(0, 10) > todayKey).map(item => {
                  const isSelected = selectedPlannerEventIds.includes(item.id);
                  return <button type="button" key={`event-${item.id}`} aria-pressed={isSelected} className={`${styles.plannerTaskChoice} ${styles.plannerEventChoice} ${isSelected ? styles.plannerEventChoiceSelected : ''}`} onClick={() => togglePlannerEvent(item.id)}>
                    <span className={styles.taskChoiceCheck} aria-hidden="true">{isSelected ? '✓' : ''}</span>
                    <span className={styles.taskChoiceText}><strong>{item.title}</strong><small>{item.details || 'Calendar event'} · {new Intl.DateTimeFormat('en', { month:'short', day:'numeric', timeZone: PLANNER_TIME_ZONE }).format(new Date(item.date))}</small></span>
                    <span className={`${styles.taskChoicePriority} ${styles.eventTypeBadge}`}>EVENT</span>
                  </button>;
                })}
              </div>
            </>}
          </div>
          <div className={styles.fields}>
            <div className={styles.field}><label htmlFor="planner-time">Study time per day</label><select id="planner-time" value={dailyMinutes} onChange={event => setDailyMinutes(Number(event.target.value))}><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option><option value="90">1.5 hours</option><option value="120">2 hours</option></select></div>
            <button className={styles.primary} disabled={loading || (!selectedPlannerTaskIds.length && !selectedPlannerEventIds.length)} type="submit">{loading ? 'Creating your plan…' : plan ? 'Regenerate plan' : 'Build a study plan'}</button>
          </div>
          <details className={styles.preferences}>
            <summary>Study preferences and availability</summary>
            <p className={styles.preferenceHint}>Times are shown in Philippine Time (PHT). Tell Study AI when you can study and it will schedule sessions inside this window.</p>
            <div className={styles.preferenceDays} aria-label="Available study days">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <button type="button" key={day} aria-pressed={studySettings.days.includes(day)} className={studySettings.days.includes(day) ? styles.preferenceDayActive : ''} onClick={() => toggleStudyDay(day)}>{day}</button>)}
            </div>
            <div className={styles.preferenceFields}>
              <label>Available from<input type="time" value={studySettings.availableFrom} onChange={event => setStudySettings(current => ({ ...current, availableFrom: event.target.value }))} /></label>
              <label>Available until<input type="time" value={studySettings.availableUntil} onChange={event => setStudySettings(current => ({ ...current, availableUntil: event.target.value }))} /></label>
              <label>Focus session<select value={studySettings.sessionMinutes} onChange={event => setStudySettings(current => ({ ...current, sessionMinutes: Number(event.target.value) }))}><option value="25">25 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></label>
              <label>Break between sessions<select value={studySettings.breakMinutes} onChange={event => setStudySettings(current => ({ ...current, breakMinutes: Number(event.target.value) }))}><option value="5">5 minutes</option><option value="10">10 minutes</option><option value="15">15 minutes</option></select></label>
            </div>
          </details>
          {error && <p className={styles.alert} role="alert">{error}</p>}
          {notice && <p className={styles.success} role="status">{notice}</p>}
        </form>

        <section className={`${styles.panel} ${styles.calendarPanel}`} aria-label={calendarView === 'month' ? 'Monthly study calendar' : 'Weekly study schedule chart'}>
          <div className={styles.calendarToolbar}>
            <div><span className={styles.sectionKicker}>YOUR PLAN</span><h2>{calendarView === 'month' ? 'Monthly calendar' : 'Weekly schedule'}</h2><p className={styles.copy}>{calendarView === 'month' ? new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: PLANNER_TIME_ZONE }).format(displayedMonth) : 'Times use PHT. Drag blocks vertically to change their time, or across days to reschedule. Select a block for its session steps.'}</p></div>
            <div className={styles.calendarActions}>
              <div className={styles.viewSwitch} aria-label="Calendar view">
                <button type="button" className={calendarView === 'month' ? styles.viewActive : ''} onClick={() => switchCalendarView('month')}>Month</button>
                <button type="button" className={calendarView === 'week' ? styles.viewActive : ''} onClick={() => switchCalendarView('week')}>Week</button>
              </div>
              {calendarView === 'month' && <>
              <button type="button" className={styles.todayButton} onClick={() => { setMonthOffset(0); setSelectedDate(todayKey); }}>Today</button>
              <div className={styles.weekNav} aria-label="Change month">
                <button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)}><span aria-hidden="true">‹</span></button>
                <button type="button" aria-label="Next month" onClick={() => changeMonth(1)}><span aria-hidden="true">›</span></button>
              </div>
              </>}
              {calendarView === 'week' && <div className={styles.weekNav} aria-label="Change week">
                <button type="button" aria-label="Previous week" onClick={() => changeWeek(-1)}><span aria-hidden="true">‹</span></button>
                <button type="button" aria-label="Next week" onClick={() => changeWeek(1)}><span aria-hidden="true">›</span></button>
              </div>}
            </div>
          </div>

          {calendarView === 'month' ? <div key={calendarMotionKey} className={`${styles.monthGrid} ${styles.calendarGridTransition}`}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span className={styles.weekday} key={day}>{day}</span>)}
            {monthDays.map(date => {
              const dateKey = localDateKey(date);
              const dayTasks = calendarEvents.filter(task => task.dateKey === dateKey);
              const isSelected = selectedDate === dateKey;
              return <button type="button" key={dateKey} className={`${styles.dayCell} ${date.getUTCMonth() !== displayedMonth.getUTCMonth() ? styles.outsideMonth : ''} ${isSelected ? styles.daySelected : ''} ${dateKey === todayKey ? styles.todayCell : ''} ${dropTargetDate === dateKey ? styles.dropTarget : ''}`} onClick={() => setSelectedDate(dateKey)} onDragOver={event => { event.preventDefault(); setDropTargetDate(dateKey); }} onDragLeave={() => setDropTargetDate('')} onDrop={event => handleCalendarDrop(event, dateKey)} aria-pressed={isSelected}>
                <span className={styles.dayNumber}>{date.getUTCDate()}</span>
                {dayTasks.length > 0 && <span className={styles.dayEvents}>{dayTasks.slice(0, 2).map(task => <span draggable onDragStart={event => dragStart(event, task.source === 'event' ? 'event' : task.source === 'task' ? 'task' : 'plan', task.source === 'plan' ? task.key : task.id, task.title || task.text)} onDragEnd={dragEnd} className={`${styles.eventPill} ${task.source === 'event' ? styles.eventPillYellow : ''}`} key={task.key} title="Drag to move to another date or drag to the delete area">{task.title || task.text}</span>)}{dayTasks.length > 2 && <span className={styles.moreEvents}>+{dayTasks.length - 2} more</span>}</span>}
              </button>;
            })}
          </div> : <div key={calendarMotionKey} className={`${styles.chartScroller} ${styles.calendarGridTransition}`}>
            <div className={styles.weekChart} style={{ '--chart-height': `${chartHeight}px`, '--all-day-height': `${allDayHeight}px` }}>
              <span className={styles.chartCorner}>TIME</span>
              {studyWeekDays.map(date => {
                const dateKey = localDateKey(date);
                return <button type="button" key={`head-${dateKey}`} className={`${styles.chartHeading} ${dateKey === selectedDate ? styles.chartHeadingSelected : ''} ${dateKey === todayKey ? styles.chartHeadingToday : ''}`} onClick={() => setSelectedDate(dateKey)} aria-pressed={dateKey === selectedDate}>
                  <span>{new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: PLANNER_TIME_ZONE }).format(date)}</span><strong>{date.getUTCDate()}</strong>
                </button>;
              })}
              <div className={styles.chartTimeAxis}>
                <b className={styles.allDayLabel}>EVENTS<br />&amp; DUE</b>
                {timeTicks.map(tick => <span key={tick} style={{ top: `${allDayHeight + (tick - chartStart) / chartDuration * chartHeight}px` }}>{clockLabel(tick)}</span>)}
              </div>
              {studyWeekDays.map(date => {
                const dateKey = localDateKey(date);
                const dayTasks = calendarEvents.filter(task => task.dateKey === dateKey);
                const deadlines = dayTasks.filter(task => task.source === 'task' || task.source === 'event');
                const blocks = dayTasks.filter(task => task.source === 'plan' && task.startTime);
                return <div onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setDropTargetDate(dateKey); }} onDragLeave={() => setDropTargetDate('')} onDrop={event => {
                  let item = null;
                  try { item = JSON.parse(event.dataTransfer.getData('application/x-ifocus-calendar-item') || 'null'); } catch {}
                  let nextTime = '';
                  if (item?.type === 'plan') {
                    const block = scheduledTasks.find(task => task.key === item.id);
                    if (block) {
                      const bounds = event.currentTarget.getBoundingClientRect();
                      const elapsedRatio = Math.max(0, Math.min(1, (event.clientY - bounds.top - allDayHeight) / chartHeight));
                      const proposed = chartStart + elapsedRatio * chartDuration;
                      const latestStart = Math.max(chartStart, chartEnd - block.minutes);
                      nextTime = clockValue(Math.max(chartStart, Math.min(latestStart, Math.round(proposed / 5) * 5)));
                    }
                  }
                  handleCalendarDrop(event, dateKey, nextTime);
                }} className={`${styles.chartDayCell} ${dateKey === selectedDate ? styles.chartDaySelected : ''} ${dropTargetDate === dateKey ? styles.dropTarget : ''}`} key={`col-${dateKey}`} style={{ height: `${chartHeight + allDayHeight + 14}px` }}>
                  <div className={styles.allDayStack}>
                    {deadlines.slice(0, 3).map(task => <button type="button" draggable onClick={() => openDayEvents(dateKey)} onDragStart={event => dragStart(event, task.source === 'event' ? 'event' : 'task', task.id, task.source === 'event' ? task.title : task.text)} onDragEnd={dragEnd} className={`${styles.chartDeadline} ${task.source === 'task' ? styles.chartTaskDeadline : ''}`} key={task.key} title={`${task.source === 'event' ? 'Event' : 'Due'}: ${task.title || task.text}`}><small>{task.source === 'event' ? 'EVENT' : 'DEADLINE'}</small><span>{task.title || task.text}</span></button>)}
                    {deadlines.length > 3 && <button type="button" className={styles.viewAllEvents} onClick={() => openDayEvents(dateKey)}>+{deadlines.length - 3} more · View all</button>}
                    {!deadlines.length && <span className={styles.noAllDayEvents}>No events</span>}
                  </div>
                  {chartGridTicks.map(tick => <span className={`${styles.chartGridLine} ${(tick - chartStart) % 60 === 0 ? styles.chartGridHour : ''}`} key={tick} style={{ top: `${allDayHeight + (tick - chartStart) / chartDuration * chartHeight}px` }} />)}
                  {blocks.map(task => {
                    const top = allDayHeight + (minutesOfDay(task.startTime) - chartStart) / chartDuration * chartHeight;
                    const height = Math.max(1, task.minutes / chartDuration * chartHeight);
                    const formattedStart = clockLabel(minutesOfDay(task.startTime));
                    return <button type="button" draggable onDragStart={event => dragStart(event, 'plan', task.key, task.title)} onDragEnd={dragEnd} className={`${styles.chartBlock} ${selectedStudyBlockKey === task.key ? styles.chartBlockSelected : ''}`} key={task.key} style={{ top: `${top}px`, height: `${height}px` }} title={`${formattedStart} PHT · ${task.title} · Drag to move or delete`} onClick={() => { setSelectedDate(dateKey); setSelectedStudyBlockKey(task.key); }} aria-label={`View details for ${task.title}, ${formattedStart} Philippine time, ${task.minutes} minutes. Drag to move or delete.`}>
                      <small>{formattedStart} PHT · {task.minutes} min</small><strong>{task.title}</strong>{task.sourceTaskText && <span>{task.sourceTaskText}</span>}
                    </button>;
                  })}
                  {!blocks.length && !deadlines.length && <span className={styles.chartNoEvents}>No events</span>}
                </div>;
              })}
            </div>
          </div>}

          {selectedStudyBlock && <section className={styles.blockDetails} ref={blockDetailsRef} aria-labelledby="study-block-details-title">
            <div className={styles.blockDetailsHeader}><div><span className={styles.sectionKicker}>STUDY SESSION DETAILS</span><h3 id="study-block-details-title">{selectedStudyBlock.title}</h3></div><button type="button" className={styles.closeDetails} onClick={() => setSelectedStudyBlockKey('')} aria-label="Close study session details">×</button></div>
            <p className={styles.blockTaskContext}><strong>For: {selectedStudyBlock.sourceTaskText || selectedSourceEvent?.title || 'Selected task'}</strong>{(selectedSourceTask?.details || selectedSourceEvent?.details) && <span>{selectedSourceTask?.details || selectedSourceEvent?.details}</span>}</p>
            <div className={styles.blockMeta}><span>{new Intl.DateTimeFormat('en', { weekday:'long', month:'short', day:'numeric', timeZone: PLANNER_TIME_ZONE }).format(selectedStudyBlock.date)}</span><span>{clockLabel(minutesOfDay(selectedStudyBlock.startTime))} PHT</span><span>{selectedStudyBlock.minutes} minutes</span><span>{selectedStudyBlock.priority} priority</span>{(selectedSourceTask?.deadline || selectedSourceEvent?.date) && <span>Due {new Intl.DateTimeFormat('en', { month:'short', day:'numeric', year:'numeric', timeZone: PLANNER_TIME_ZONE }).format(new Date(selectedSourceTask?.deadline || selectedSourceEvent?.date))}</span>}</div>
            <div className={styles.sessionTimeEditor}>
              <label htmlFor="session-start-time">Start time <span>Philippine time</span></label>
              <select id="session-start-time" value={timeDraft} onChange={event => setTimeDraft(event.target.value)}>
                {selectedTimeChoices.map(time => <option value={time} key={time}>{clockLabel(minutesOfDay(time))}</option>)}
              </select>
              <button type="button" className={styles.saveTimeButton} onClick={saveStudyBlockTime} disabled={!timeDraft || timeDraft === selectedStudyBlock.startTime || savingSessionTime}>{savingSessionTime ? 'Saving…' : 'Save time'}</button>
            </div>
            <h4>What to do in this session</h4>
            {selectedStudyBlock.studySteps?.length ? <ol className={styles.blockSteps}>{selectedStudyBlock.studySteps.map((step, index) => <li key={`${selectedStudyBlock.key}-${index}`}><span>{index + 1}</span><p>{step}</p></li>)}</ol> : <p className={styles.blockFallback}>Review the task instructions, choose one part that fits this session, then record what you completed and what remains.</p>}
          </section>}

          <div className={styles.selectedDayPanel}>
            <div className={styles.selectedDayHeader}>
              <div><span className={styles.sectionKicker}>DAY VIEW</span><h3>{new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', timeZone: PLANNER_TIME_ZONE }).format(calendarDate(selectedDate))}</h3><p className={styles.copy}>{selectedTasks.find(task => task.dayFocus)?.dayFocus || 'Review events and study blocks for this day, or add a new event.'}</p></div>
            </div>
            {selectedTasks.length ? <div className={styles.taskList}>{selectedTasks.map(task => {
              if (task.source === 'task' || task.source === 'event') return <div draggable onDragStart={event => dragStart(event, task.source === 'event' ? 'event' : 'task', task.id, task.source === 'event' ? task.title : task.text)} onDragEnd={dragEnd} className={`${styles.taskRow} ${task.source === 'event' ? styles.eventRow : styles.taskDeadlineRow}`} key={task.key} title="Drag to move to another date or drag to the delete area">
                <span className={styles.eventMark} aria-hidden="true" />
                <span className={styles.taskInfo}><strong>{task.source === 'event' ? task.title : task.text}</strong><small>{task.details || (task.source === 'event' ? 'Calendar event' : 'Task deadline')} · {task.priority || 'medium'} priority</small></span>
                {task.completed && <span className={styles.addedBadge}>Done</span>}
              </div>;
              return <label draggable onDragStart={event => dragStart(event, 'plan', task.key, task.title)} onDragEnd={dragEnd} className={`${styles.taskRow} ${styles.planRow}`} key={task.key} title="Drag to move this study block, or check it to mark done">
                <input type="checkbox" checked={false} onChange={() => completeStudySession(task)} aria-label={`Mark ${task.title} done`} />
                <span className={styles.taskTime}>{task.minutes}<small>min</small></span>
                <span className={styles.taskInfo}><strong>{task.title}</strong><small>{task.sourceTaskText ? `For: ${task.sourceTaskText} · ` : ''}{task.startTime ? `${clockLabel(minutesOfDay(task.startTime))} PHT · ` : ''}{task.minutes} min · {task.priority} priority</small></span>
              </label>;
            })}</div> : <div className={styles.dayEmpty}>No events on this date yet. Add one below or generate an AI study plan.</div>}
            <form className={styles.eventForm} onSubmit={addCalendarEvent}>
              <div className={styles.eventFormHeading}><strong>Add an event</strong><span>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: PLANNER_TIME_ZONE }).format(calendarDate(selectedDate))}</span></div>
              <div className={styles.eventFields}>
                <input aria-label="Event title" value={eventTitle} onChange={event => setEventTitle(event.target.value)} maxLength={180} placeholder="e.g. Biology exam" required />
                <select aria-label="Event priority" value={eventPriority} onChange={event => setEventPriority(event.target.value)}><option value="low">Low priority</option><option value="medium">Medium priority</option><option value="high">High priority</option></select>
                <input aria-label="Event description" value={eventDescription} onChange={event => setEventDescription(event.target.value)} maxLength={4000} placeholder="Description" />
                <button className={styles.secondary} disabled={savingEvent || !eventTitle.trim()} type="submit">{savingEvent ? 'Adding…' : 'Add event'}</button>
              </div>
            </form>
          </div>
        </section>
      </div>

      <aside className={`${styles.panel} ${styles.sidebar}`}>
        <span className={styles.sectionKicker}>AT A GLANCE</span><h2>{plan ? plan.title : 'Plan your week'}</h2>
        {plan ? <>
          <p className={styles.copy}>{scheduledTasks.length} suggested study block{scheduledTasks.length === 1 ? '' : 's'} across {plan.days.length} days.</p>
          <div className={styles.summaryStats}><div><strong>{plan.days.length}</strong><span>study days</span></div><div><strong>{scheduledTasks.reduce((total, task) => total + task.minutes, 0)}</strong><span>total minutes</span></div></div>
          <div className={styles.sidebarDivider} />
          <p className={styles.sidebarHint}>{activeStudySessions.length} session{activeStudySessions.length === 1 ? '' : 's'} remaining. Check a session when you finish it; completed sessions leave the calendar.</p>
        </> : <>
          <p className={styles.copy}>Choose tasks and set your available study days and hours. Study AI will build a weekly plan around their deadlines.</p>
          <ol className={styles.steps}><li><span>1</span>Choose tasks from your list.</li><li><span>2</span>Set available days and study hours.</li><li><span>3</span>Review and adjust your weekly study blocks.</li><li><span>4</span>Check sessions off as you complete them.</li></ol>
          <Link href="/assistant" className={styles.secondaryLink}>Ask Study AI <span aria-hidden="true">→</span></Link>
        </>}
      </aside>
    </div>
    {draggingItem && <div className={styles.deleteDropZone} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }} onDrop={handleDeleteDrop} role="region" aria-label="Delete or remove dragged calendar item">
      <span className={styles.deleteIcon} aria-hidden="true">×</span>
      <span><strong>{draggingItem.type === 'task' ? 'Remove task deadline' : draggingItem.type === 'event' ? 'Delete event' : 'Delete study session'}</strong><small>Drop “{draggingItem.label || 'calendar item'}” here</small></span>
    </div>}
    <dialog ref={eventListRef} className={styles.dayEventsDialog} aria-labelledby="calendar-events-title">
      <div className={styles.dayEventsContent}>
        <header><div><span className={styles.sectionKicker}>EVENTS &amp; DEADLINES</span><h2 id="calendar-events-title">{eventListDate ? new Date(`${eventListDate}T12:00:00+08:00`).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', timeZone: PLANNER_TIME_ZONE }) : 'Day details'}</h2></div><button type="button" aria-label="Close calendar events" onClick={() => eventListRef.current?.close()}>×</button></header>
        <div className={styles.fullEventList}>{popupEvents.map(item => <article key={item.key} className={item.source === 'event' ? styles.fullCalendarEvent : styles.fullTaskDeadline}><span>{item.source === 'event' ? 'Event' : 'Task deadline'}</span><h3>{item.title || item.text}</h3>{item.details && <p>{item.details}</p>}</article>)}</div>
        <button type="button" className={styles.primary} onClick={() => { setSelectedDate(eventListDate); eventListRef.current?.close(); }}>Open this day</button>
      </div>
    </dialog>
    {completionModalOpen && <div className={styles.completionOverlay} role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setCompletionModalOpen(false); }}>
      <section className={styles.completionModal} role="dialog" aria-modal="true" aria-labelledby="plan-complete-title">
        <span className={styles.completionMark} aria-hidden="true">✓</span>
        <h2 id="plan-complete-title">Study plan complete</h2>
        <p>You’ve finished every study session in this plan. Nice work keeping your progress moving.</p>
        <button className={styles.primary} type="button" onClick={() => setCompletionModalOpen(false)}>Done</button>
      </section>
    </div>}
  </section>;
}
