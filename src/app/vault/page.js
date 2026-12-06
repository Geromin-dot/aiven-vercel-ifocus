"use client";

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './Vault.module.css';

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function inlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/\[\[color=(#[\da-f]{6})\]\]([\s\S]*?)\[\[\/color\]\]/gi, '<span style="color:$1">$2</span>')
    .replace(/\[\[highlight=(#[\da-f]{6})\]\]([\s\S]*?)\[\[\/highlight\]\]/gi, '<span style="background-color:$1">$2</span>')
    .replace(/\[\[underline\]\]([\s\S]*?)\[\[\/underline\]\]/g, '<u>$1</u>')
    .replace(/\[\[size=(12|14|16|18|24|32)\]\]([\s\S]*?)\[\[\/size\]\]/g, '<span style="font-size:$1px">$2</span>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/_(.+?)_/g, '<em>$1</em>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>');
}

function markdownToHtml(markdown) {
  const blocks = [];
  let paragraph = [];
  let listType = '';
  let listItems = [];
  const flushParagraph = () => {
    if (paragraph.length) blocks.push(`<p>${inlineMarkdown(paragraph.join(' '))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (listItems.length) blocks.push(`<${listType}>${listItems.map(item => `<li>${inlineMarkdown(item)}</li>`).join('')}</${listType}>`);
    listType = ''; listItems = [];
  };

  for (const line of String(markdown || '').replace(/\r/g, '').split('\n')) {
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (heading) {
      flushParagraph(); flushList();
      const level = heading[1].length;
      blocks.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
    } else if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) {
      flushParagraph(); flushList(); blocks.push('<hr>');
    } else if (bullet || ordered) {
      flushParagraph();
      const nextType = bullet ? 'ul' : 'ol';
      if (listType && listType !== nextType) flushList();
      listType = nextType;
      listItems.push((bullet || ordered)[1]);
    } else if (/^\s*>\s?/.test(line)) {
      flushParagraph(); flushList();
      blocks.push(`<blockquote><p>${inlineMarkdown(line.replace(/^\s*>\s?/, ''))}</p></blockquote>`);
    } else if (!line.trim()) {
      flushParagraph(); flushList();
    } else {
      flushList(); paragraph.push(line.trim());
    }
  }
  flushParagraph(); flushList();
  return blocks.join('');
}

function inlineHtmlToMarkdown(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const tag = node.tagName.toLowerCase();
  if (['script', 'style', 'iframe', 'img', 'svg'].includes(tag)) return '';
  const text = Array.from(node.childNodes).map(inlineHtmlToMarkdown).join('');
  if (tag === 'strong' || tag === 'b') return `**${text}**`;
  if (tag === 'em' || tag === 'i') return `*${text}*`;
  if (tag === 's' || tag === 'del' || tag === 'strike') return `~~${text}~~`;
  if (tag === 'u') return `[[underline]]${text}[[/underline]]`;
  if (tag === 'code') return `\`${text}\``;
  if (tag === 'font') {
    const color = toHexColor(node.getAttribute('color'));
    return color ? `[[color=${color}]]${text}[[/color]]` : text;
  }
  if (tag === 'span') {
    const size = (node.style.fontSize || '').match(/^(12|14|16|18|24|32)px$/)?.[1];
    let formatted = text;
    const color = toHexColor(node.style.color);
    const highlight = toHexColor(node.style.backgroundColor);
    if (size) formatted = `[[size=${size}]]${formatted}[[/size]]`;
    if (color) formatted = `[[color=${color}]]${formatted}[[/color]]`;
    if (highlight) formatted = `[[highlight=${highlight}]]${formatted}[[/highlight]]`;
    return formatted;
  }
  if (tag === 'br') return '\n';
  return text;
}

function toHexColor(color) {
  if (!color) return '';
  const hex = color.match(/^#([\da-f]{6})$/i);
  if (hex) return `#${hex[1].toLowerCase()}`;
  const rgb = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!rgb) return '';
  return `#${rgb.slice(1, 4).map(channel => Number(channel).toString(16).padStart(2, '0')).join('')}`;
}

function htmlToMarkdown(html) {
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = parsed.body.firstElementChild;
  if (!root) return '';
  function block(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.trim();
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    if (['script', 'style', 'iframe', 'img', 'svg'].includes(tag)) return '';
    const children = Array.from(node.childNodes);
    if (tag === 'ul' || tag === 'ol') {
      return children.filter(child => child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'li').map((item, index) => {
        const text = Array.from(item.childNodes).filter(child => !(child.nodeType === Node.ELEMENT_NODE && ['ul', 'ol'].includes(child.tagName.toLowerCase()))).map(inlineHtmlToMarkdown).join('').trim();
        const nested = Array.from(item.children).filter(child => ['ul', 'ol'].includes(child.tagName.toLowerCase())).map(block).join('\n');
        return `${tag === 'ol' ? `${index + 1}.` : '-'} ${text}${nested ? `\n${nested}` : ''}`;
      }).join('\n');
    }
    if (tag === 'blockquote') return children.map(block).join('\n').split('\n').map(line => `> ${line}`).join('\n');
    if (tag === 'hr') return '---';
    const text = (tag === 'pre' ? node.textContent : children.map(inlineHtmlToMarkdown).join('')).trim();
    if (!text) return '';
    if (/^h[1-3]$/.test(tag)) return `${'#'.repeat(Number(tag[1]))} ${text}`;
    if (tag === 'pre') return `\`\`\`\n${text}\n\`\`\``;
    if (['p', 'div', 'section'].includes(tag)) return text;
    return text;
  }
  return Array.from(root.childNodes).map(block).filter(Boolean).join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

export default function VaultPage() {
  const [notes, setNotes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanStage, setScanStage] = useState('reading');
  const [scanFileName, setScanFileName] = useState('');
  const documentInputRef = useRef(null);
  const editorRef = useRef(null);
  const selectionRef = useRef(null);
  const contentRef = useRef(content);
  const [editorLoadVersion, setEditorLoadVersion] = useState(0);
  contentRef.current = content;

  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = markdownToHtml(contentRef.current);
  }, [editorLoadVersion]);

  const loadNotes = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/notes', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load your notes.');
      setNotes(data);
      if (selectedId) {
        const current = data.find(note => note.id === selectedId);
        if (current) { setTitle(current.title); setContent(current.content); setEditorLoadVersion(version => version + 1); }
      }
    } catch (loadError) { setError(loadError.message); }
    finally { setLoading(false); }
  }, [selectedId]);

  useEffect(() => { Promise.resolve().then(loadNotes); }, [loadNotes]);

  function startNewNote() {
    setSelectedId(null); setTitle(''); setContent(''); setError(''); setNotice('');
    setEditorLoadVersion(version => version + 1);
  }

  async function scanDocument(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const extension = file.name.toLowerCase().split('.').pop();
    if (!['pdf', 'docx', 'txt', 'md'].includes(extension)) {
      setError('Choose a PDF, DOCX, TXT, or MD file.'); return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Choose a file up to 3 MB. Split or compress a larger document.'); return;
    }
    setScanStage('reading'); setScanFileName(file.name);
    setScanning(true); setError(''); setNotice('');
    try {
      const fileBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = () => reject(new Error('Could not read this study file.'));
        reader.readAsDataURL(file);
      });
      setScanStage('creating');
      const response = await fetch('/api/ai/notes/scan-file', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileBase64, fileName: file.name }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create a reviewer from this file.');
      setSelectedId(null); setTitle(data.title); setContent(data.content); setEditorLoadVersion(version => version + 1);
      setNotice(`AI reviewer created from ${extension.toUpperCase()}. Review it, then save it to your vault.`);
    } catch (scanError) { setError(scanError.message); }
    finally { setScanning(false); }
  }

  function openNote(note) {
    setSelectedId(note.id); setTitle(note.title); setContent(note.content); setEditorLoadVersion(version => version + 1); setError(''); setNotice('');
  }

  function syncEditorContent() {
    if (editorRef.current) {
      const nextContent = htmlToMarkdown(editorRef.current.innerHTML);
      setContent(nextContent);
      setError(nextContent.length > 30000 ? 'Reviewers can contain up to 30,000 characters.' : '');
    }
  }

  function runEditorCommand(command, value = null) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const selection = window.getSelection();
    if (!editor.innerHTML.trim()) {
      editor.innerHTML = '<p><br></p>';
      const paragraph = editor.firstElementChild;
      const range = document.createRange();
      range.selectNodeContents(paragraph);
      range.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(range);
    } else if (selectionRef.current && selection) {
      selection.removeAllRanges();
      selection.addRange(selectionRef.current);
    }
    document.execCommand(command, false, value);
    selectionRef.current = null;
    syncEditorContent();
  }

  function toggleList(listTag) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const selection = window.getSelection();
    if (!editor.innerHTML.trim()) editor.innerHTML = '<p><br></p>';
    if (selectionRef.current && selection) {
      selection.removeAllRanges();
      selection.addRange(selectionRef.current);
    }
    if (!selection?.rangeCount) return;

    const range = selection.getRangeAt(0);
    const closestList = node => node?.nodeType === Node.ELEMENT_NODE ? node.closest('ul, ol') : node?.parentElement?.closest('ul, ol');
    const startList = closestList(range.startContainer);
    const endList = closestList(range.endContainer);
    let focusTarget;

    if (startList && startList === endList && editor.contains(startList)) {
      if (startList.tagName.toLowerCase() === listTag) {
        const paragraphs = Array.from(startList.children).filter(item => item.tagName === 'LI').map(item => {
          const paragraph = document.createElement('p');
          paragraph.innerHTML = item.innerHTML || '<br>';
          return paragraph;
        });
        paragraphs.forEach(paragraph => startList.parentNode.insertBefore(paragraph, startList));
        focusTarget = paragraphs[0];
        startList.remove();
      } else {
        const replacement = document.createElement(listTag);
        replacement.innerHTML = startList.innerHTML;
        startList.replaceWith(replacement);
        focusTarget = replacement.querySelector('li');
      }
    } else {
      const directBlock = node => {
        let current = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
        if (current === editor) return null;
        while (current?.parentElement && current.parentElement !== editor) current = current.parentElement;
        return current?.parentElement === editor ? current : null;
      };
      const startBlock = directBlock(range.startContainer) || editor.firstChild;
      const endBlock = directBlock(range.endContainer) || startBlock;
      const children = Array.from(editor.childNodes);
      const startIndex = children.indexOf(startBlock);
      const endIndex = children.indexOf(endBlock);
      const blocks = startIndex >= 0 && endIndex >= startIndex
        ? children.slice(startIndex, endIndex + 1).filter(node => node.nodeType === Node.TEXT_NODE ? node.nodeValue.trim() : node.nodeType === Node.ELEMENT_NODE && !['UL', 'OL'].includes(node.tagName))
        : [startBlock].filter(Boolean);
      if (!blocks.length) return;
      const list = document.createElement(listTag);
      editor.insertBefore(list, blocks[0]);
      for (const block of blocks) {
        const item = document.createElement('li');
        if (block.nodeType === Node.TEXT_NODE) item.textContent = block.nodeValue;
        else item.innerHTML = block.innerHTML || '<br>';
        list.appendChild(item);
        block.remove();
      }
      focusTarget = list.lastElementChild;
    }

    if (focusTarget && selection) {
      const nextRange = document.createRange();
      nextRange.selectNodeContents(focusTarget);
      nextRange.collapse(false);
      selection.removeAllRanges();
      selection.addRange(nextRange);
    }
    selectionRef.current = null;
    syncEditorContent();
  }

  function formatBlock(tag) {
    runEditorCommand('formatBlock', tag);
  }

  function rememberEditorSelection(event) {
    event.preventDefault();
    captureEditorSelection();
  }

  function captureEditorSelection() {
    const selection = window.getSelection();
    if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
      selectionRef.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function applyFontSize(size) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const selection = window.getSelection();
    if (selectionRef.current && selection) {
      selection.removeAllRanges();
      selection.addRange(selectionRef.current);
    }
    if (!selection?.rangeCount || selection.isCollapsed || !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) {
      setNotice('Select some text in the reviewer, then choose its size.');
      selectionRef.current = null;
      return;
    }
    const range = selection.getRangeAt(0);
    const span = document.createElement('span');
    span.style.fontSize = `${size}px`;
    span.appendChild(range.extractContents());
    range.insertNode(span);
    const nextRange = document.createRange();
    nextRange.selectNodeContents(span);
    selection.removeAllRanges();
    selection.addRange(nextRange);
    selectionRef.current = null;
    syncEditorContent();
  }

  function applyColor(command, color) {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection) return;
    editor.focus();
    if (selectionRef.current) {
      selection.removeAllRanges();
      selection.addRange(selectionRef.current);
    }
    if (!selection.rangeCount || selection.isCollapsed || !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) {
      setNotice('Select some text in the reviewer, then choose a color.');
      selectionRef.current = null;
      return;
    }
    document.execCommand(command, false, color);
    selectionRef.current = null;
    syncEditorContent();
  }

  function handleEditorKeyDown(event) {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    let command = '';
    if (key === 'z') command = event.shiftKey ? 'redo' : 'undo';
    else if (key === 'y') command = 'redo';
    else if (key === 'b') command = 'bold';
    else if (key === 'i') command = 'italic';
    else if (key === 'u') command = 'underline';
    else if (event.altKey && /^Digit[1-3]$/.test(event.code)) {
      event.preventDefault();
      formatBlock(`H${event.code.slice(-1)}`);
      return;
    } else if (event.shiftKey && event.code === 'Digit7') command = 'numberedList';
    else if (event.shiftKey && event.code === 'Digit8') command = 'bulletedList';
    if (!command) return;
    event.preventDefault();
    if (command === 'numberedList') toggleList('ol');
    else if (command === 'bulletedList') toggleList('ul');
    else runEditorCommand(command);
  }

  async function saveNote(event) {
    event.preventDefault();
    if (saving) return;
    const currentContent = editorRef.current ? htmlToMarkdown(editorRef.current.innerHTML) : content;
    if (!currentContent.trim()) { setContent(''); return; }
    setContent(currentContent);
    setSaving(true); setError(''); setNotice('');
    const editing = Boolean(selectedId);
    try {
      const response = await fetch('/api/notes', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(editing ? { id: selectedId } : {}), title, content: currentContent }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save this note.');
      setNotes(current => [data, ...current.filter(note => note.id !== data.id)].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)));
      setSelectedId(data.id); setTitle(data.title); setContent(data.content); setNotice('Note saved to your Notes Vault.');
    } catch (saveError) { setError(saveError.message); }
    finally { setSaving(false); }
  }

  async function deleteNote() {
    if (!selectedId || !window.confirm('Delete this note from your Notes Vault?')) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/notes', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: selectedId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not delete this note.');
      setNotes(current => current.filter(note => note.id !== selectedId)); startNewNote(); setNotice('Note deleted.');
    } catch (deleteError) { setError(deleteError.message); }
    finally { setSaving(false); }
  }

  const filteredNotes = notes.filter(note => `${note.title} ${note.content}`.toLowerCase().includes(search.toLowerCase()));

  return <section className={styles.page} data-page="vault">
    <header className={styles.header}><div><p className="ifocus-page-eyebrow">IFOCUS STUDY TOOLS</p><h1 className="ifocus-page-title">Notes Vault</h1><p className="ifocus-page-description">Save, organize, and revisit your study reviewers. Notes are private to your account.</p></div><div className={styles.headerActions}><input ref={documentInputRef} type="file" accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx,text/plain,.txt,.md,text/markdown" className={styles.hiddenInput} onChange={scanDocument} /><button className={styles.secondary} type="button" onClick={() => documentInputRef.current?.click()} disabled={scanning}>{scanning ? 'Creating reviewer…' : 'Create reviewer from file'}</button><button className={styles.primary} type="button" onClick={startNewNote} disabled={scanning}>+ New note</button></div></header>
    <div className={styles.layout}>
      <aside className={styles.list}>
        <label className="sr-only" htmlFor="vault-search">Search saved notes</label><input id="vault-search" className={styles.search} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search notes" />
        <div className={styles.listTitle}><strong>Saved notes</strong><span className={styles.count}>{notes.length}</span></div>
        {loading ? <p className={styles.empty}>Loading saved notes…</p> : filteredNotes.length ? filteredNotes.map(note => <button key={note.id} type="button" className={`${styles.note} ${selectedId === note.id ? styles.selected : ''}`} onClick={() => openNote(note)} disabled={scanning}><strong>{note.title}</strong><span>{new Date(note.updatedAt).toLocaleDateString()} · {note.content.length} characters</span></button>) : <p className={styles.empty}>{notes.length ? 'No notes match your search.' : 'No saved notes yet.'}</p>}
      </aside>
      <form className={styles.editor} onSubmit={saveNote}>
        {scanning && <div className={styles.creationOverlay} role="status" aria-live="polite" aria-atomic="true">
          <div className={styles.creationCard}>
            <div className={styles.documentAnimation} aria-hidden="true">
              <svg viewBox="0 0 96 112" fill="none"><path d="M20 8h38l20 20v73H20z" fill="#fff" stroke="#a8c5b0" strokeWidth="2" /><path d="M58 8v22h20" stroke="#a8c5b0" strokeWidth="2" /><path className={styles.documentLine} d="M32 47h32M32 58h27M32 69h32M32 80h22" stroke="#91b09a" strokeWidth="3" strokeLinecap="round" /></svg>
              <span className={styles.scanBeam} />
            </div>
            <span className={styles.creationEyebrow}>AI REVIEWER</span>
            <h3>{scanStage === 'reading' ? 'Reading your file…' : 'Creating your reviewer…'}</h3>
            <p>{scanStage === 'reading' ? 'Preparing your document for Study AI.' : 'Study AI is reading your material and organizing it into editable study notes.'}</p>
            <span className={styles.creationFileName}>{scanFileName}</span>
            <div className={styles.creationActivity} aria-hidden="true"><span /></div>
            <small>Please keep this page open. Your reviewer will appear here when it is ready.</small>
          </div>
        </div>}
        <div className={styles.editorHeader}><div><h2>{selectedId ? 'Edit reviewer' : 'New reviewer'}</h2><p>{selectedId ? 'Saved to your account' : 'Write, paste, or create one from a PDF, DOCX, TXT, or MD file.'}</p></div><div className={styles.actions}>{selectedId && <><Link className={styles.secondary} href={`/flashcards?noteId=${encodeURIComponent(selectedId)}`}>Make flashcards</Link><button className={styles.danger} type="button" onClick={deleteNote} disabled={saving || scanning}>Delete</button></>}<button className={styles.primary} type="submit" disabled={saving || scanning || !title.trim() || !content.trim() || content.length > 30000}>{saving ? 'Saving…' : selectedId ? 'Save changes' : 'Save reviewer'}</button></div></div>
        <label className="sr-only" htmlFor="vault-title">Note title</label><input id="vault-title" disabled={scanning} className={styles.field} value={title} onChange={event => setTitle(event.target.value)} maxLength={120} required placeholder="Note title" />
        <div className={styles.formatToolbar} inert={scanning ? true : undefined} role="toolbar" aria-label="Reviewer formatting">
          <select className={styles.fontSize} aria-label="Text size" title="Select text, then choose its size" defaultValue="16" onMouseDown={captureEditorSelection} onChange={event => applyFontSize(event.target.value)}><option value="12">12</option><option value="14">14</option><option value="16">16</option><option value="18">18</option><option value="24">24</option><option value="32">32</option></select>
          <span className={styles.toolbarDivider} />
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => runEditorCommand('bold')} aria-label="Bold" title="Bold"><strong>B</strong></button>
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => runEditorCommand('italic')} aria-label="Italic" title="Italic"><em>I</em></button>
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => runEditorCommand('underline')} aria-label="Underline" title="Underline"><u>U</u></button>
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => runEditorCommand('strikeThrough')} aria-label="Strikethrough" title="Strikethrough"><s>S</s></button>
          <label className={styles.colorControl} title="Text color"><span aria-hidden="true">A</span><input type="color" defaultValue="#29322c" aria-label="Text color" onMouseDown={captureEditorSelection} onChange={event => applyColor('foreColor', event.target.value)} /></label>
          <label className={`${styles.colorControl} ${styles.highlightControl}`} title="Highlight color"><span aria-hidden="true">H</span><input type="color" defaultValue="#fff2a8" aria-label="Highlight color" onMouseDown={captureEditorSelection} onChange={event => applyColor('hiliteColor', event.target.value)} /></label>
          <span className={styles.toolbarDivider} />
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => formatBlock('H2')} aria-label="Heading" title="Heading">H2</button>
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => formatBlock('H3')} aria-label="Subheading" title="Subheading">H3</button>
          <span className={styles.toolbarDivider} />
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => toggleList('ul')} aria-label="Bulleted list" title="Bulleted list">• List</button>
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => toggleList('ol')} aria-label="Numbered list" title="Numbered list">1. List</button>
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => formatBlock('BLOCKQUOTE')} aria-label="Quote" title="Quote">Quote</button>
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => runEditorCommand('insertHorizontalRule')} aria-label="Divider" title="Divider">—</button>
          <button type="button" className={styles.formatButton} onMouseDown={rememberEditorSelection} onClick={() => runEditorCommand('removeFormat')} aria-label="Clear formatting" title="Clear formatting">Clear</button>
          <span className={styles.toolbarHint}>Ctrl+Z undo · Ctrl+Shift+Z redo · Ctrl+B/I/U · Ctrl+Shift+7/8 lists</span>
        </div>
        <label className="sr-only" htmlFor="vault-content">Note content</label>
        <div id="vault-content" ref={editorRef} className={`${styles.field} ${styles.content}`} contentEditable={!scanning} role="textbox" aria-label="Reviewer content" aria-multiline="true" data-placeholder="Add lecture notes, a reviewer, or key concepts…" suppressContentEditableWarning onInput={syncEditorContent} onKeyDown={handleEditorKeyDown} onPaste={event => { event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain')); syncEditorContent(); }} />
        <p className={styles.editorHint}>{content.length.toLocaleString()} / 30,000 characters · Changes save as you format when you save the reviewer.</p>
        {error && <p role="alert" className={`${styles.message} ${styles.error}`}>{error}{error.includes('sign in') && <> <Link className={styles.signin} href="/login">Sign in</Link></>}</p>}
        {notice && <p role="status" className={`${styles.message} ${styles.success}`}>{notice}</p>}
      </form>
    </div>
  </section>;
}
