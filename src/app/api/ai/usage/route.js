import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route';
import { AI_DAILY_LIMITS, aiUsageDay } from '@/lib/aiDailyUsage';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.error) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });
  try {
    const day = aiUsageDay();
    const usage = Object.fromEntries(Object.keys(AI_DAILY_LIMITS).map(feature => [feature, { unlimited: true, limit: null, remaining: null }]));
    return NextResponse.json({ day, usage }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not load AI usage.' }, { status: 503 });
  }
}
