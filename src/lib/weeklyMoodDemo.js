import dataset from '@/data/weekly-mood-demo.json';

export const MOOD_DEMO_SCENARIOS = dataset.scenarios.map(({ id, label, expected }) => ({ id, label, expected }));
export function getMoodDemo(id) {
  const scenario = dataset.scenarios.find(item => item.id === id);
  if (!scenario) return null;
  return {
    weekStart: dataset.weekStart,
    source: 'synthetic',
    scenario: scenario.id,
    label: scenario.label,
    expected: scenario.expected,
    description: dataset.purpose,
    entries: scenario.checkIns.map((entry, index) => ({
      id: `demo-${scenario.id}-${index}`,
      mood: entry.mood,
      createdAt: new Date(Date.parse(`${dataset.weekStart}T${entry.time}:00+08:00`) + entry.day * 86400000).toISOString(),
    })),
    review: null,
  };
}
