import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { moodWeek, MOOD_LABELS } from '@/lib/weeklyMood';
import { callGemini } from '@/lib/gemini';
import { canUseStudyAI, AI_VERIFICATION_MESSAGE } from '@/lib/aiVerification';
import { getMoodDemo } from '@/lib/weeklyMoodDemo';

export const maxDuration = 60;

export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.error) return NextResponse.json({ error: 'Please sign in to use AI Coach.' }, { status: 401 });
  if (!canUseStudyAI(session.user)) return NextResponse.json({ error: AI_VERIFICATION_MESSAGE }, { status: 403 });
  try {
    const rawBody = await request.text();
    let body = {};
    try { body = rawBody ? JSON.parse(rawBody) : {}; } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    const demo = body.demoScenario ? getMoodDemo(body.demoScenario) : null;
    if (body.demoScenario && !demo) return NextResponse.json({ error: 'Choose a valid sample dataset.' }, { status: 400 });
    const week = moodWeek();
    if (demo) week.key = demo.weekStart;
    const entries = demo ? demo.entries.map(entry => ({ ...entry, createdAt: new Date(entry.createdAt) })) : await prisma.moodCheckIn.findMany({ where: { userId: session.user.id, createdAt: { gte: week.start, lt: week.end } }, orderBy: { createdAt: 'asc' } });
    if (!entries.length) return NextResponse.json({ error: 'Add a mood check-in on Home before requesting recommendations.' }, { status: 422 });
    const saved = demo ? null : await prisma.weeklyMoodReview.findUnique({ where: { userId_weekStart: { userId: session.user.id, weekStart: week.key } } });
    const existing = saved && JSON.parse(saved.review);
    if (existing?.lastEntryId === entries.at(-1).id) return NextResponse.json(existing, { headers: { 'Cache-Control': 'no-store' } });
    const counts = Object.fromEntries(Object.keys(MOOD_LABELS).map(mood => [MOOD_LABELS[mood], entries.filter(entry => entry.mood === mood).length]));
    const days = [...new Set(entries.map(entry => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(entry.createdAt)))];
    const prompt = `You are iFocus AI Coach. Give practical academic study recommendations in clear English based ONLY on this student's recorded mood check-ins for the current Monday-Sunday week in Philippine Time. These are self-reported study preferences, not clinical assessments. Never diagnose, infer a disorder, call the pattern mood swings, identify burnout, or claim causation, measured productivity, or improvement. Do not infer anything about days without check-ins. If fewer than 3 distinct days are recorded, explicitly say the data is limited and avoid claiming a weekly trend. The week may still be ongoing. Repeated check-ins do not represent more days. Suggest 3 specific, optional actions covering study pacing, task starting order, and breaks. For repeated stress/distraction suggest lighter manageable starts; for focused/energy entries suggest optional harder work while retaining breaks. Do not instruct a student to push through exhaustion. No medication or treatment advice. Return JSON only: {"summary":"short evidence-based overview","recommendations":[{"title":"short action title","reason":"tie to recorded evidence","action":"specific practical action"}]}. Use exactly 3 recommendations. Data: ${JSON.stringify({ weekStart: week.key, recordedDays: days.length, checkIns: entries.length, counts, timeline: entries.map(entry => ({ mood: MOOD_LABELS[entry.mood], at: entry.createdAt.toISOString() })) })}`;
    const generationPrompt = demo ? `This is a SYNTHETIC TEST DATASET for a fictional student, not the signed-in student's mood history. Explicitly identify this as a sample-data review. Describe the fictional pattern without making claims about the real user.\n${prompt}` : prompt;
    let result;
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (apiKey) {
      const response = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6-luna', input: generationPrompt, reasoning: { effort: 'low' }, text: { format: { type: 'json_object' } }, store: false }), signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error('AI request failed');
      const output = await response.json();
      if (output.status !== 'completed') throw new Error('AI request incomplete');
      result = JSON.parse((output.output || []).filter(item => item.type === 'message').flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join(''));
    } else {
      result = await callGemini({ parts: [{ text: generationPrompt }], preferredModel: 'gemini-2.5-flash', timeoutMs: 25000, totalTimeoutMs: 45000, maxRetries: 0, cache: false, generationConfig: { temperature: 0.25, responseMimeType: 'application/json' } });
    }
    if (typeof result.summary !== 'string' || !Array.isArray(result.recommendations) || result.recommendations.length !== 3 || result.recommendations.some(item => !item || ['title', 'reason', 'action'].some(key => typeof item[key] !== 'string' || !item[key].trim()))) throw new Error('Invalid recommendations');
    const clean = value => value.replace(/\bburnout\b/gi, 'fatigue').replace(/\bmood swings\b/gi, 'mood changes');
    const review = { summary: clean(result.summary), recommendations: result.recommendations.map(item => ({ title: clean(item.title), reason: clean(item.reason), action: clean(item.action) })), checkInCount: entries.length, recordedDays: days.length, lastEntryId: entries.at(-1).id, generatedAt: new Date().toISOString() };
    if (demo) return NextResponse.json({ ...review, source: 'synthetic', demoScenario: demo.scenario }, { headers: { 'Cache-Control': 'no-store' } });
    await prisma.weeklyMoodReview.upsert({ where: { userId_weekStart: { userId: session.user.id, weekStart: week.key } }, create: { userId: session.user.id, weekStart: week.key, review: JSON.stringify(review) }, update: { review: JSON.stringify(review) } });
    return NextResponse.json(review, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Could not generate weekly recommendations. Please try again. Your check-ins and saved review are preserved.' }, { status: 503 }); }
}
