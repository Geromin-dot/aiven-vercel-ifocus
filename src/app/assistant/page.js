"use client";

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import styles from './StudyAssistant.module.css';
import { chatGuidance as guidanceFor } from '@/lib/chatGuidance';

const TEXT_ATTACHMENT_THRESHOLD = 3000;

function formatChatMarkdown(text) {
  // Keep lettered choices readable even in older replies that put them on one line.
  return (text.match(/(?:^|\s)[A-D]\)\s/g) || []).length > 1
    ? text.replace(/(^|\s)([A-D]\))\s/g, '\n\n$2 ')
    : text;
}

function downloadText(attachment) {
  const url = URL.createObjectURL(new Blob([attachment.text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = attachment.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function TextAttachment({ attachment, onRemove }) {
  return <div className={styles.attachment}>
    <svg width="22" height="26" viewBox="0 0 24 28" fill="none" aria-hidden="true"><path d="M4 1h10l6 6v19H4zM14 1v7h6M8 14h8M8 18h8M8 22h5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
    <div><strong>{attachment.name}</strong><small>Text document · {attachment.text.length.toLocaleString()} characters</small></div>
    <button type="button" onClick={() => downloadText(attachment)} aria-label={`Download ${attachment.name}`}>Download</button>
    {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${attachment.name}`}>Remove</button>}
  </div>;
}

export default function StudyAssistantPage() {
  const { data: session } = useSession();
  return <StudyChat key={session?.user?.id || 'guest'} userId={session?.user?.id} />;
}

function StudyChat({ userId }) {
  const [chatId, setChatId] = useState(null);
  const [chats, setChats] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(Boolean(userId));
  const [saveError, setSaveError] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState([]);
  const attachmentNumber = useRef(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeGuidance, setActiveGuidance] = useState(null);
  const guidanceDialogRef = useRef(null);
  const endRef = useRef(null);
  const conversationRef = useRef(null);
  const composerRef = useRef(null);

  useEffect(() => {
    if (activeGuidance && !guidanceDialogRef.current?.open) guidanceDialogRef.current?.showModal();
  }, [activeGuidance]);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    fetch('/api/study-chats', { cache: 'no-store' }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (active) setChats(result);
    }).catch(() => { if (active) setSaveError('Could not load chat history.'); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [userId]);

  async function saveChat(id, items) {
    const first = items.find(item => item.role === 'user');
    const title = first?.displayText || first?.attachments?.[0]?.name || first?.content || 'Study conversation';
    try {
      const response = await fetch('/api/study-chats', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, title, messages: items }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setChats(previous => [result, ...previous.filter(item => item.id !== id)]);
      setSaveError('');
    } catch (requestError) { setSaveError(requestError.message || 'Could not save this chat.'); }
  }

  async function openChat(id) {
    setHistoryLoading(true);
    try {
      const response = await fetch(`/api/study-chats?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setChatId(id); setMessages(result.messages); setDraft(''); setAttachments([]); setError(''); setHistoryOpen(false);
      requestAnimationFrame(() => conversationRef.current?.scrollTo({ top: conversationRef.current.scrollHeight }));
    } catch (requestError) { setSaveError(requestError.message); }
    finally { setHistoryLoading(false); }
  }

  async function sendQuestion(question = draft) {
    let text = question.trim();
    if ((!text && !attachments.length) || loading) return;
    const sentAttachments = [...attachments];
    if (text.length >= TEXT_ATTACHMENT_THRESHOLD) {
      sentAttachments.push({ name: `Pasted-notes-${++attachmentNumber.current}.txt`, text });
      text = '';
    }
    const content = [text, ...sentAttachments.map(item => `Attached text document: ${item.name}\n${item.text}`)].filter(Boolean).join('\n\n');
    const prior = messages;
    const activeChatId = chatId || crypto.randomUUID();
    setChatId(activeChatId);
    const pendingMessages = [...prior, { role: 'user', content, displayText: text, attachments: sentAttachments }];
    setMessages(pendingMessages);
    setDraft('');
    setAttachments([]);
    setError('');
    setLoading(true);
    await saveChat(activeChatId, pendingMessages);
    try {
      const response = await fetch('/api/ai/study-assistant', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'chat', message: content, history: prior.map(({ role, content }) => ({ role, content })) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Study Chat is unavailable right now.');
      const reply = { role: 'assistant', content: data.answer, ...(data.guidance ? { guidance: data.guidance } : {}) };
      const completedMessages = [...pendingMessages, reply];
      setMessages(completedMessages);
      const guidance = guidanceFor(reply);
      if (guidance) setActiveGuidance(guidance);
      await saveChat(activeChatId, completedMessages);
      requestAnimationFrame(() => conversationRef.current?.scrollTo({ top: conversationRef.current.scrollHeight, behavior: 'smooth' }));
    } catch (requestError) {
      setError(requestError.message);
      setMessages(prior);
      setDraft(text);
      setAttachments(sentAttachments);
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(event) {
    event.preventDefault();
    sendQuestion();
  }

  function preparePrompt(prompt) {
    setDraft(prompt);
    requestAnimationFrame(() => composerRef.current?.focus());
  }

  return <section className={`${styles.page} study-chat-viewport`}>
    <header className={styles.intro}>
      <p className="ifocus-page-eyebrow">IFOCUS STUDY TOOLS</p>
      <h1 className="ifocus-page-title">Study Chat</h1>
      <p className="ifocus-page-description">Ask a question, explore an idea, or get help with schoolwork. Study Chat can explain, brainstorm, summarize, or work through a problem with you.</p>
    </header>
    <div className={styles.workspace}>
      <aside className={`${styles.historyPanel} ${historyOpen ? styles.historyVisible : ''}`} aria-label="Saved chat history">
        <div className={styles.historyHeading}><strong>Chat history</strong><button className={styles.mobileHistoryToggle} type="button" onClick={() => setHistoryOpen(false)}>Close</button></div>
        <button className={styles.newChat} type="button" disabled={loading || historyLoading} onClick={() => { setMessages([]); setChatId(null); setDraft(''); setAttachments([]); setError(''); setHistoryOpen(false); }}>+ New chat</button>
        <div className={styles.historyList}>
          {historyLoading ? <p>Loading your chats…</p> : !chats.length ? <p>Your conversations will appear here after you send a message.</p> : chats.map(chat => <button type="button" key={chat.id} disabled={loading || historyLoading} aria-current={chat.id === chatId ? 'true' : undefined} onClick={() => openChat(chat.id)}><span>{chat.title}</span><small>{new Date(chat.updatedAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}</small></button>)}
        </div>
      </aside>
      <div className={styles.surface}>
      <div className={styles.toolbar}><span className={styles.toolbarTitle}>Study Chat</span><div className={styles.chatControls}>
        <span className={styles.status}>{loading ? 'Writing an answer…' : 'Ready'}</span>
        <button className={styles.mobileHistoryToggle} type="button" disabled={loading} aria-expanded={historyOpen} onClick={() => setHistoryOpen(value => !value)}>Chat history</button>
      </div></div>
      <div ref={conversationRef} className={styles.conversation} aria-live="polite">
        {messages.length === 0 ? <div className={styles.empty}>
          <h2>What would you like help with?</h2>
          <p>Ask anything you are working through, or choose a quick start.</p>
          <div className={styles.suggestions}>
            <button className={styles.suggestion} type="button" onClick={() => preparePrompt('Explain this topic step by step: ')}>Explain a topic</button>
            <button className={styles.suggestion} type="button" onClick={() => preparePrompt('Quiz me on this topic, one question at a time: ')}>Quiz me</button>
            <button className={styles.suggestion} type="button" onClick={() => preparePrompt('Give me a short summary of this topic: ')}>Summarize a topic</button>
          </div>
        </div> : messages.map((message, index) => <article key={`${message.role}-${index}`} className={`${styles.message} ${message.role === 'user' ? styles.user : ''}`}>
          <span className={styles.speaker}>{message.role === 'user' ? 'You' : 'Study Chat'}</span>
          {message.attachments?.map((attachment, attachmentIndex) => <TextAttachment key={attachmentIndex} attachment={attachment} />)}
          {guidanceFor(message) ? <div className={styles.guidanceCard}><strong>{guidanceFor(message).title}</strong><p>Please pause studying and reach out to someone you trust. Support guidance is available below.</p><button type="button" onClick={() => setActiveGuidance(guidanceFor(message))}>View support guidance</button></div> : message.role === 'assistant' ? <div className={styles.markdown}><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false, trust: false }]]}>{formatChatMarkdown(message.content)}</ReactMarkdown></div> : (message.displayText ?? message.content)}
        </article>)}
        {loading && <div className={styles.message}><span className={styles.speaker}>Study Chat</span>Writing an answer…</div>}
        <div ref={endRef} />
      </div>
      <nav className={styles.quickActions} aria-label="Quick study actions">
        <span>Quick actions</span>
        <Link href="/planner">Should we make a study schedule?</Link>
        <Link href="/flashcards">Generate flashcards</Link>
        <Link href="/vault">Open Notes Vault</Link>
      </nav>
      {error && <p className={styles.alert} role="alert">{error}</p>}
      {saveError && <p className={styles.alert} role="alert">{saveError} {chatId && messages.length > 0 && <button type="button" disabled={loading} onClick={() => saveChat(chatId, messages)}>Retry saving</button>}</p>}
      {attachments.length > 0 && <div className={styles.pendingAttachments} aria-label="Attached notes">
        {attachments.map((attachment, index) => <TextAttachment key={attachment.name} attachment={attachment} onRemove={() => setAttachments(items => items.filter((_, itemIndex) => itemIndex !== index))} />)}
      </div>}
      <form className={styles.composer} onSubmit={onSubmit}>
        <textarea ref={composerRef} aria-label="Message Study Chat" value={draft} onChange={event => setDraft(event.target.value)} placeholder="Message Study Chat…" onPaste={event => {
          const pastedText = event.clipboardData.getData('text/plain');
          if (pastedText.length < TEXT_ATTACHMENT_THRESHOLD) return;
          event.preventDefault();
          setAttachments(items => [...items, { name: `Pasted-notes-${++attachmentNumber.current}.txt`, text: pastedText }]);
        }} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); onSubmit(event); } }} />
        <button className={styles.send} disabled={loading || (!draft.trim() && !attachments.length)} type="submit">Send</button>
      </form>
      <footer className={styles.below}><span>Need help planning? <Link href="/planner">Create a study schedule</Link></span></footer>
      </div>
    </div>
    <dialog ref={guidanceDialogRef} className={styles.guidanceDialog} aria-labelledby="study-support-title" onClose={() => setActiveGuidance(null)}>
      {activeGuidance && <div className={styles.guidanceContent}>
        <header><div><span>STUDENT SUPPORT</span><h2 id="study-support-title">{activeGuidance.title}</h2></div><button type="button" aria-label="Close support guidance" onClick={() => guidanceDialogRef.current?.close()}>Close</button></header>
        <div className={styles.markdown}><ReactMarkdown>{activeGuidance.message}</ReactMarkdown></div>
        {activeGuidance.contacts?.length > 0 && <section className={styles.supportContacts} aria-label="Support contacts">{activeGuidance.contacts.map((contact, index) => <div key={index}>{contact.label}</div>)}</section>}
        <p className={styles.supportNote}>You can also reach out to your school guidance counselor or a qualified mental health professional. You can reopen this guidance from the conversation.</p>
        <button type="button" onClick={() => guidanceDialogRef.current?.close()}>Back to conversation</button>
      </div>}
    </dialog>
  </section>;
}
