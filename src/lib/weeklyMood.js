export function moodWeek(now = new Date()) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const start = new Date(`${date}T00:00:00+08:00`);
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  start.setUTCDate(start.getUTCDate() - ((day + 6) % 7));
  return { key: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(start), start, end: new Date(start.getTime() + 7 * 86400000) };
}

export const MOOD_LABELS = { Stressed: 'Stressed', Distracted: 'Distracted', Engaged: 'Focused', Motivated: 'Energy' };
