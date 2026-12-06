import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route';
import { prisma } from '../../../../lib/prisma';

function validPlan(plan) {
  return plan && typeof plan === 'object' && typeof plan.title === 'string' && typeof plan.startDate === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(plan.startDate) && Array.isArray(plan.days) && plan.days.length <= 91
    && plan.days.every(day => Number.isInteger(day.dayOffset) && day.dayOffset >= 0 && day.dayOffset <= 90 && Array.isArray(day.tasks) && day.tasks.length <= 3);
}

export async function PATCH(request, { params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.studyPlan.findFirst({ where: { id, userId: session.user.id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: 'Study plan not found.' }, { status: 404 });
  const body = await request.json();
  if (!validPlan(body.plan)) return NextResponse.json({ error: 'The updated study plan is invalid.' }, { status: 400 });
  const plan = {
    ...body.plan,
    title: body.plan.title.slice(0, 100),
    days: body.plan.days.map(day => ({ ...day, label: String(day.label || '').slice(0, 40), focus: String(day.focus || '').slice(0, 180), tasks: day.tasks.map(task => ({ ...task, sessionId: typeof task.sessionId === 'string' && task.sessionId ? task.sessionId : randomUUID(), title: String(task.title || '').slice(0, 180), startTime: /^\d{2}:\d{2}$/.test(task.startTime || '') ? task.startTime : '', minutes: Math.max(5, Math.min(480, Number(task.minutes) || 25)), studySteps: Array.isArray(task.studySteps) ? task.studySteps.map(step => String(step).slice(0, 240)).slice(0, 4) : [] })) })),
    savedTaskKeys: Array.isArray(body.plan.savedTaskKeys) ? body.plan.savedTaskKeys.filter(key => typeof key === 'string').slice(0, 500) : [],
  };
  const sessionIds = new Set(plan.days.flatMap(day => day.tasks.map(task => task.sessionId)));
  plan.completedSessionIds = Array.isArray(body.plan.completedSessionIds) ? [...new Set(body.plan.completedSessionIds.filter(id => typeof id === 'string' && sessionIds.has(id)))].slice(0, 500) : [];
  const startDate = new Date(`${plan.startDate}T00:00:00.000Z`);
  if (Number.isNaN(startDate.getTime())) return NextResponse.json({ error: 'The plan start date is invalid.' }, { status: 400 });
  await prisma.studyPlan.update({ where: { id }, data: { title: plan.title, planData: JSON.stringify(plan), startDate } });
  return NextResponse.json({ success: true });
}
