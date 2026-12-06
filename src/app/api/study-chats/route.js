import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';

async function currentUser() {
  const session = await getServerSession(authOptions);
  return session?.user?.id && !session.error ? session.user.id : null;
}

export async function GET(request) {
  const userId = await currentUser();
  if (!userId) return NextResponse.json({ error: 'Please sign in to view your chats.' }, { status: 401 });
  try {
    const id = new URL(request.url).searchParams.get('id');
    if (id) {
      const chat = await prisma.studyChat.findFirst({ where: { id, userId } });
      if (!chat) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 });
      return NextResponse.json({ ...chat, messages: JSON.parse(chat.messages) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const chats = await prisma.studyChat.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, select: { id: true, title: true, updatedAt: true } });
    return NextResponse.json(chats, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not load your chats.' }, { status: 503 });
  }
}

export async function PUT(request) {
  const userId = await currentUser();
  if (!userId) return NextResponse.json({ error: 'Please sign in to save your chats.' }, { status: 401 });
  try {
    const body = await request.json();
    if (typeof body.id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(body.id) || !Array.isArray(body.messages) || !body.messages.length || body.messages.some(item => !item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string' || (item.attachments !== undefined && (!Array.isArray(item.attachments) || item.attachments.some(file => !file || typeof file.name !== 'string' || typeof file.text !== 'string'))))) {
      return NextResponse.json({ error: 'Invalid chat.' }, { status: 400 });
    }
    const title = String(body.title || 'Study conversation').trim().slice(0, 100);
    const existing = await prisma.studyChat.findUnique({ where: { id: body.id }, select: { userId: true } });
    if (existing && existing.userId !== userId) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 });
    const chat = await prisma.studyChat.upsert({ where: { id: body.id }, create: { id: body.id, title, messages: JSON.stringify(body.messages), userId }, update: { title, messages: JSON.stringify(body.messages) }, select: { id: true, title: true, updatedAt: true } });
    return NextResponse.json(chat, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not save your chat. Please try again.' }, { status: 503 });
  }
}
