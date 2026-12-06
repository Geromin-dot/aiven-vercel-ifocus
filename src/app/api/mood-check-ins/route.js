import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { moodWeek, MOOD_LABELS } from '@/lib/weeklyMood';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.error) return NextResponse.json({ error: 'Please sign in to view weekly check-ins.' }, { status: 401 });
  try {
    const week = moodWeek();
    const [entries, saved] = await Promise.all([
      prisma.moodCheckIn.findMany({ where: { userId: session.user.id, createdAt: { gte: week.start, lt: week.end } }, orderBy: { createdAt: 'asc' } }),
      prisma.weeklyMoodReview.findUnique({ where: { userId_weekStart: { userId: session.user.id, weekStart: week.key } } }),
    ]);
    return NextResponse.json({ weekStart: week.key, entries, review: saved ? JSON.parse(saved.review) : null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Could not load your weekly check-ins.' }, { status: 503 }); }
}

export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.error) return NextResponse.json({ error: 'Please sign in to save mood check-ins.' }, { status: 401 });
  try {
    const { mood } = await request.json();
    if (!Object.hasOwn(MOOD_LABELS, mood)) return NextResponse.json({ error: 'Choose a mood.' }, { status: 400 });
    const entry = await prisma.moodCheckIn.create({ data: { userId: session.user.id, mood } });
    return NextResponse.json({ id: entry.id }, { status: 201 });
  } catch { return NextResponse.json({ error: 'Your timer was updated, but the mood check-in could not be saved. Please try again.' }, { status: 503 }); }
}
