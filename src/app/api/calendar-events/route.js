import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route';
import { prisma } from '../../../lib/prisma';

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const events = await prisma.calendarEvent.findMany({ where: { userId: session.user.id }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] });
  return NextResponse.json(events, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json();
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : '';
  const date = parseDate(body.date);
  if (!title || !date) return NextResponse.json({ error: 'Add an event title and a valid date.' }, { status: 400 });
  const priority = ['low', 'medium', 'high'].includes(body.priority) ? body.priority : 'medium';
  const description = typeof body.description === 'string' ? body.description : body.details;
  const event = await prisma.calendarEvent.create({ data: { userId: session.user.id, title, date, priority, details: typeof description === 'string' ? description.trim().slice(0, 4000) || null : null } });
  return NextResponse.json(event, { status: 201 });
}
