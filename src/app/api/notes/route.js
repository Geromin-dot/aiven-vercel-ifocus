import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';

async function authenticatedUser() {
  const session = await getServerSession(authOptions);
  return session?.user?.id && !session.error ? session.user.id : null;
}

export async function GET() {
  const userId = await authenticatedUser();
  if (!userId) return NextResponse.json({ error: 'Please sign in to access your Notes Vault.' }, { status: 401 });
  try {
    const notes = await prisma.studyNote.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } });
    return NextResponse.json(notes, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Notes Vault load failed:', error);
    return NextResponse.json({ error: 'Could not load your saved notes.' }, { status: 503 });
  }
}

export async function POST(request) {
  const userId = await authenticatedUser();
  if (!userId) return NextResponse.json({ error: 'Please sign in to save a note.' }, { status: 401 });
  try {
    const body = await request.json();
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 30000) : '';
    if (!title || !content) return NextResponse.json({ error: 'Add a title and some note content.' }, { status: 400 });
    const note = await prisma.studyNote.create({ data: { title, content, userId } });
    return NextResponse.json(note, { status: 201 });
  } catch (error) {
    console.error('Notes Vault save failed:', error);
    return NextResponse.json({ error: 'Could not save this note.' }, { status: 503 });
  }
}

export async function PUT(request) {
  const userId = await authenticatedUser();
  if (!userId) return NextResponse.json({ error: 'Please sign in to edit a note.' }, { status: 401 });
  try {
    const body = await request.json();
    const id = typeof body.id === 'string' ? body.id : '';
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 30000) : '';
    if (!id || !title || !content) return NextResponse.json({ error: 'A saved note, title, and content are required.' }, { status: 400 });
    const result = await prisma.studyNote.updateMany({ where: { id, userId }, data: { title, content } });
    if (!result.count) return NextResponse.json({ error: 'Note not found.' }, { status: 404 });
    const note = await prisma.studyNote.findFirst({ where: { id, userId } });
    return NextResponse.json(note);
  } catch (error) {
    console.error('Notes Vault update failed:', error);
    return NextResponse.json({ error: 'Could not update this note.' }, { status: 503 });
  }
}

export async function DELETE(request) {
  const userId = await authenticatedUser();
  if (!userId) return NextResponse.json({ error: 'Please sign in to delete a note.' }, { status: 401 });
  try {
    const { id } = await request.json();
    if (typeof id !== 'string' || !id) return NextResponse.json({ error: 'A saved note is required.' }, { status: 400 });
    const result = await prisma.studyNote.deleteMany({ where: { id, userId } });
    if (!result.count) return NextResponse.json({ error: 'Note not found.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Notes Vault delete failed:', error);
    return NextResponse.json({ error: 'Could not delete this note.' }, { status: 503 });
  }
}
