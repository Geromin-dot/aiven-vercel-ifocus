import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route';
import { prisma } from '../../../../lib/prisma';

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export async function PATCH(request, { params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.calendarEvent.findFirst({ where: { id, userId: session.user.id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
  const body = await request.json();
  const date = parseDate(body.date);
  if (!date) return NextResponse.json({ error: 'Choose a valid event date.' }, { status: 400 });
  const event = await prisma.calendarEvent.update({ where: { id }, data: { date } });
  return NextResponse.json(event);
}

export async function DELETE(request, { params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.calendarEvent.findFirst({ where: { id, userId: session.user.id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
  await prisma.calendarEvent.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
