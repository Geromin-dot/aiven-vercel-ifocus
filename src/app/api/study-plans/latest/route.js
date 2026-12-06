import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route';
import { prisma } from '../../../../lib/prisma';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const saved = await prisma.studyPlan.findFirst({ where: { userId: session.user.id }, orderBy: { updatedAt: 'desc' } });
  if (!saved) return NextResponse.json(null, { headers: { 'Cache-Control': 'no-store' } });
  try {
    const plan = JSON.parse(saved.planData);
    const legacySaved = new Set(Array.isArray(plan.savedTaskKeys) ? plan.savedTaskKeys : []);
    const completed = new Set(Array.isArray(plan.completedSessionIds) ? plan.completedSessionIds : []);
    let changed = false;
    plan.days = (Array.isArray(plan.days) ? plan.days : []).map((day, dayIndex) => ({ ...day, tasks: (Array.isArray(day.tasks) ? day.tasks : []).map((task, taskIndex) => {
      let sessionId = task.sessionId;
      if (typeof sessionId !== 'string' || !sessionId) { sessionId = randomUUID(); changed = true; }
      if (legacySaved.has(`${dayIndex}-${taskIndex}`)) { completed.add(sessionId); changed = true; }
      return { ...task, sessionId };
    }) }));
    plan.completedSessionIds = [...completed];
    if (!Array.isArray(plan.savedTaskKeys)) { plan.savedTaskKeys = []; changed = true; }
    if (changed) await prisma.studyPlan.update({ where: { id: saved.id }, data: { planData: JSON.stringify(plan) } });
    return NextResponse.json({ ...plan, id: saved.id }, { headers: { 'Cache-Control': 'no-store' } });
  }
  catch { return NextResponse.json({ error: 'The saved study plan could not be read.' }, { status: 500 }); }
}
