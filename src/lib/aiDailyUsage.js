// Null means no application-enforced daily quota.
export const AI_DAILY_LIMITS = { reflection: null, flashcards: null, studyAssistant: null };

export function aiUsageDay(now = Date.now()) {
  return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export async function reserveDailyAIRequest(userId, feature) {
  if (!Object.hasOwn(AI_DAILY_LIMITS, feature)) throw new Error('Unknown AI feature.');
  return { allowed: true, unlimited: true, limit: null, remaining: null, used: null, day: aiUsageDay() };
}
