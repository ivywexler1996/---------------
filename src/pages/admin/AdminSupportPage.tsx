import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  MessageSquare,
  PencilLine,
  RefreshCw,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  X
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { adminApi } from '../../lib/api';
import type { AdminSupportThreadEntry, AdminSupportFolder } from '../../types/admin';
import type { SupportMessage } from '../../types/support';

type StatusFilter = 'open' | 'closed' | 'all';

export function AdminSupportPage() {
  const { accessToken } = useAuth();
  const [threads, setThreads] = useState<AdminSupportThreadEntry[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadStatus, setThreadStatus] = useState<StatusFilter>('open');
  const [searchValue, setSearchValue] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [threadsLoading, setThreadsLoading] = useState(false);
  const [threadsError, setThreadsError] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [replyValue, setReplyValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [isDeletingThread, setIsDeletingThread] = useState(false);
  const [folders, setFolders] = useState<AdminSupportFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [sortMode, setSortMode] = useState<'recent' | 'oldest' | 'unread'>('recent');
  const [noteValue, setNoteValue] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);
  const [threadMuted, setThreadMuted] = useState(false);
  const [muteUpdating, setMuteUpdating] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchValue.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [searchValue]);

  const loadThreads = useCallback(async () => {
    if (!accessToken) return;
    setThreadsLoading(true);
    setThreadsError(null);
    try {
      const folderParam = activeFolderId === 'all' ? undefined : activeFolderId === 'none' ? '' : activeFolderId;
      const response = await adminApi.getSupportThreads(accessToken, {
        status: threadStatus === 'all' ? undefined : threadStatus,
        search: debouncedSearch || undefined,
        folderId: folderParam
      });
      setThreads(response.threads);
      if (!response.threads.some(entry => entry.thread.id === selectedThreadId)) {
        setSelectedThreadId(response.threads[0]?.thread.id ?? null);
      }
    } catch (error) {
      setThreadsError(error instanceof Error ? error.message : 'Не удалось загрузить обращения.');
    } finally {
      setThreadsLoading(false);
    }
  }, [accessToken, debouncedSearch, threadStatus, selectedThreadId, activeFolderId]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const loadFolders = useCallback(async () => {
    if (!accessToken) return;
    try {
      const response = await adminApi.getSupportFolders(accessToken);
      setFolders(response.folders);
    } catch (error) {
      console.warn('[admin] failed to load folders', error);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadFolders();
  }, [loadFolders]);

  const handleFolderFilterChange = (value: string) => {
    setActiveFolderId(value);
    setSelectedThreadId(null);
  };

  const handleCreateFolder = async () => {
    if (!accessToken) return;
    const name = window.prompt('Название папки');
    if (!name || !name.trim()) return;
    try {
      const response = await adminApi.createSupportFolder(accessToken, name.trim());
      await loadFolders();
      setActiveFolderId(response.folder.id);
      setSelectedThreadId(null);
    } catch (error) {
      setThreadsError(error instanceof Error ? error.message : 'Не удалось создать папку.');
    }
  };

  const handleRenameFolder = async () => {
    if (!accessToken) return;
    if (activeFolderId === 'all' || activeFolderId === 'none') return;
    const current = folders.find(folder => folder.id === activeFolderId);
    const name = window.prompt('Новое название папки', current?.name ?? '');
    if (!name || !name.trim()) return;
    try {
      await adminApi.renameSupportFolder(accessToken, activeFolderId, name.trim());
      await loadFolders();
    } catch (error) {
      setThreadsError(error instanceof Error ? error.message : 'Не удалось переименовать папку.');
    }
  };

  const handleDeleteFolder = async () => {
    if (!accessToken) return;
    if (activeFolderId === 'all' || activeFolderId === 'none') return;
    const confirmed = window.confirm('Удалить папку? Чаты останутся без папки.');
    if (!confirmed) return;
    try {
      await adminApi.deleteSupportFolder(accessToken, activeFolderId);
      setActiveFolderId('all');
      await Promise.all([loadFolders(), loadThreads()]);
    } catch (error) {
      setThreadsError(error instanceof Error ? error.message : 'Не удалось удалить папку.');
    }
  };

  const selectedThread = useMemo(
    () => threads.find(entry => entry.thread.id === selectedThreadId) ?? null,
    [threads, selectedThreadId]
  );

  const sortedThreads = useMemo(() => {
    const list = [...threads];
    switch (sortMode) {
      case 'oldest':
        return list.sort(
          (a, b) => Date.parse(a.thread.lastMessageAt) - Date.parse(b.thread.lastMessageAt)
        );
      case 'unread':
        return list.sort((a, b) => {
          const unreadA = a.thread.unreadForAdmin > 0 ? 1 : 0;
          const unreadB = b.thread.unreadForAdmin > 0 ? 1 : 0;
          if (unreadA !== unreadB) {
            return unreadB - unreadA;
          }
          return Date.parse(b.thread.lastMessageAt) - Date.parse(a.thread.lastMessageAt);
        });
      case 'recent':
      default:
        return list.sort(
          (a, b) => Date.parse(b.thread.lastMessageAt) - Date.parse(a.thread.lastMessageAt)
        );
    }
  }, [threads, sortMode]);

  useEffect(() => {
    if (!selectedThread) {
      setNoteValue('');
      setNoteStatus(null);
      setThreadMuted(false);
      return;
    }
    setNoteValue(selectedThread.thread.adminNote ?? '');
    setNoteStatus(null);
    setThreadMuted(Boolean(selectedThread.thread.adminMuted));
  }, [selectedThread]);

  const markThreadReadLocally = useCallback((threadId: string) => {
    setThreads(prev =>
      prev.map(entry =>
        entry.thread.id === threadId
          ? {
              ...entry,
              thread: {
                ...entry.thread,
                unreadForAdmin: 0
              }
            }
          : entry
      )
    );
  }, []);

  const loadMessages = useCallback(
    async (threadId: string) => {
      if (!accessToken) return;
      setMessages([]);
      setMessagesLoading(true);
      setMessagesError(null);
      try {
        const joinResponse = await adminApi.joinSupportThread(accessToken, threadId);
        setThreads(prev =>
          prev.map(entry =>
            entry.thread.id === threadId
              ? { ...entry, thread: joinResponse.thread }
              : entry
          )
        );
        const response = await adminApi.getSupportMessages(accessToken, threadId);
        setMessages(response.messages);
        markThreadReadLocally(threadId);
      } catch (error) {
        setMessagesError(error instanceof Error ? error.message : 'Не удалось загрузить переписку.');
      } finally {
        setMessagesLoading(false);
      }
    },
    [accessToken, markThreadReadLocally]
  );

  useEffect(() => {
    if (selectedThreadId) {
      void loadMessages(selectedThreadId);
    } else {
      setMessages([]);
    }
  }, [selectedThreadId, loadMessages]);

  useEffect(() => {
    setNoteStatus(null);
  }, [noteValue]);

  const handleSendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessToken || !selectedThreadId) return;
    const targetText = editingMessageId ? editingText : replyValue;
    const trimmed = targetText.trim();
    if (!trimmed) return;
    if (!editingMessageId && selectedThread?.thread.status === 'closed') {
      setMessagesError('Обращение закрыто. Откройте новый чат, чтобы ответить.');
      return;
    }
    setIsSending(true);
    setMessagesError(null);
    try {
      if (editingMessageId) {
        const response = await adminApi.updateSupportMessage(accessToken, selectedThreadId, editingMessageId, trimmed);
        setMessages(prev =>
          prev.map(message => (message.id === editingMessageId ? { ...message, text: response.message.text, editedAt: response.message.editedAt ?? message.editedAt ?? null } : message))
        );
        setEditingMessageId(null);
        setEditingText('');
      } else {
        const response = await adminApi.sendSupportMessage(accessToken, selectedThreadId, trimmed);
        setMessages(prev => [...prev, response.message]);
        setReplyValue('');
        markThreadReadLocally(selectedThreadId);
      }
    } catch (error) {
      setMessagesError(error instanceof Error ? error.message : 'Не удалось выполнить действие.');
    } finally {
      setIsSending(false);
    }
  };

  const handleEditMessage = (messageId: string, currentText: string) => {
    setEditingMessageId(messageId);
    setEditingText(currentText);
  };

  const cancelEdit = () => {
    setEditingMessageId(null);
    setEditingText('');
  };

  const handleDeleteThread = async () => {
    if (!accessToken || !selectedThreadId || selectedThread?.thread.status !== 'closed') return;
    const confirmed = window.confirm('Удалить обращение навсегда? История будет потеряна.');
    if (!confirmed) return;
    setIsDeletingThread(true);
    try {
      await adminApi.deleteSupportThread(accessToken, selectedThreadId);
      setThreads(prev => prev.filter(entry => entry.thread.id !== selectedThreadId));
      setSelectedThreadId(null);
      setMessages([]);
      void loadThreads();
    } catch (error) {
      setMessagesError(error instanceof Error ? error.message : 'Не удалось удалить чат.');
    } finally {
      setIsDeletingThread(false);
    }
  };

  const handleCloseThread = async (threadId: string) => {
    if (!accessToken) return;
    try {
      const response = await adminApi.closeSupportThread(accessToken, threadId);
      setThreads(prev =>
        prev.map(entry =>
          entry.thread.id === threadId
            ? {
                ...entry,
                thread: response.thread
              }
            : entry
        )
      );
      if (selectedThreadId === threadId) {
        const messagesResponse = await adminApi.getSupportMessages(accessToken, threadId);
        setMessages(messagesResponse.messages);
      }
    } catch (error) {
      setMessagesError(error instanceof Error ? error.message : 'Не удалось закрыть обращение.');
    }
  };

  const handleAssignFolder = async (folderId: string) => {
    if (!accessToken || !selectedThread) return;
    try {
      const normalized = folderId === 'none' ? null : folderId;
      const response = await adminApi.assignSupportThreadFolder(accessToken, selectedThread.thread.id, normalized);
      setThreads(prev =>
        prev.map(entry =>
          entry.thread.id === selectedThread.thread.id
            ? { ...entry, thread: response.thread }
            : entry
        )
      );
      setSelectedThreadId(response.thread.id);
      void loadThreads();
    } catch (error) {
      setMessagesError(error instanceof Error ? error.message : 'Не удалось обновить папку.');
    }
  };

  const handleToggleMute = async () => {
    if (!accessToken || !selectedThread) return;
    setMuteUpdating(true);
    try {
      const response = await adminApi.setSupportThreadMuted(accessToken, selectedThread.thread.id, !threadMuted);
      setThreads(prev =>
        prev.map(entry =>
          entry.thread.id === selectedThread.thread.id
            ? { ...entry, thread: response.thread }
            : entry
        )
      );
      setThreadMuted(Boolean(response.thread.adminMuted));
    } catch (error) {
      setMessagesError(error instanceof Error ? error.message : 'Не удалось обновить настройки уведомлений.');
    } finally {
      setMuteUpdating(false);
    }
  };

  const handleSaveNote = async () => {
    if (!accessToken || !selectedThread) return;
    setIsSavingNote(true);
    setNoteStatus(null);
    try {
      const trimmed = noteValue.trim();
      const response = await adminApi.updateSupportThreadNote(accessToken, selectedThread.thread.id, trimmed ? trimmed : null);
      setThreads(prev =>
        prev.map(entry =>
          entry.thread.id === selectedThread.thread.id
            ? { ...entry, thread: response.thread }
            : entry
        )
      );
      setNoteValue(trimmed ? trimmed : '');
      setNoteStatus('Заметка сохранена');
    } catch (error) {
      setNoteStatus(error instanceof Error ? error.message : 'Не удалось сохранить заметку.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const formatThreadTitle = (entry: AdminSupportThreadEntry) => {
    if (entry.user) {
      return entry.user.name || entry.user.email;
    }
    return entry.thread.contactName || entry.thread.contactEmail || 'Гость';
  };

  const formatContactDetails = (entry: AdminSupportThreadEntry) => {
    const parts: string[] = [];
    if (entry.user) {
      parts.push(entry.user.email);
    } else {
      if (entry.thread.contactEmail) parts.push(entry.thread.contactEmail);
      if (entry.thread.contactTelegram) parts.push(entry.thread.contactTelegram);
    }
    return parts.join(' · ');
  };

  const formattedMessages = useMemo(
    () =>
      messages.map(message => ({
        ...message,
        time: new Date(message.createdAt).toLocaleString('ru-RU', {
          dateStyle: 'short',
          timeStyle: 'short'
        })
      })),
    [messages]
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-blue-600" />
          Поддержка
        </h2>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadThreads()}
            className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1.5 text-sm font-semibold text-gray-700 transition hover:border-blue-200 hover:text-blue-600"
          >
            <RefreshCw className={`h-4 w-4 ${threadsLoading ? 'animate-spin' : ''}`} />
            Обновить
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px,1fr]">
        <aside className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={searchValue}
                  onChange={event => setSearchValue(event.target.value)}
                  placeholder="Поиск"
                  className="w-full rounded-full border border-gray-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="flex gap-2">
              {(['open', 'closed', 'all'] as StatusFilter[]).map(status => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setThreadStatus(status)}
                  className={`flex-1 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    threadStatus === status
                      ? 'bg-blue-600 text-white'
                      : 'border border-gray-200 text-gray-600 hover:border-blue-200 hover:text-blue-600'
                  }`}
                >
                  {status === 'open' ? 'Открытые' : status === 'closed' ? 'Закрытые' : 'Все'}
                </button>
              ))}
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={activeFolderId}
                  onChange={event => handleFolderFilterChange(event.target.value)}
                  className="flex-1 rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">Все папки</option>
                  <option value="none">Без папки</option>
                  {folders.map(folder => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleCreateFolder}
                  className="rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-700 transition hover:border-blue-200 hover:text-blue-600"
                >
                  + Папка
                </button>
                {activeFolderId !== 'all' && activeFolderId !== 'none' && (
                  <>
                    <button
                      type="button"
                      onClick={handleRenameFolder}
                      className="rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-600 hover:border-blue-200 hover:text-blue-600"
                    >
                      Переименовать
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteFolder}
                      className="rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-600 hover:border-red-200 hover:text-red-600"
                    >
                      Удалить
                    </button>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <span>Сортировка:</span>
                <select
                  value={sortMode}
                  onChange={event => setSortMode(event.target.value as 'recent' | 'oldest' | 'unread')}
                  className="flex-1 rounded-full border border-gray-200 px-2 py-1 text-xs text-gray-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="recent">Недавние</option>
                  <option value="oldest">Старые</option>
                  <option value="unread">Непрочитанные</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2 overflow-y-auto max-h-[55vh] pr-1">
            {threadsLoading && (
              <div className="flex items-center gap-2 rounded-2xl border border-gray-200 px-3 py-2 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Загружаем обращения…
              </div>
            )}
            {threadsError && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                {threadsError}
              </div>
            )}
            {!threadsLoading && !threads.length && (
              <div className="rounded-2xl border border-dashed border-gray-200 px-3 py-6 text-center text-sm text-gray-500">
                Нет обращений.
              </div>
            )}
            {sortedThreads.map(entry => (
              <button
                key={entry.thread.id}
                type="button"
                onClick={() => setSelectedThreadId(entry.thread.id)}
                className={`w-full rounded-2xl border px-3 py-2 text-left transition ${
                  entry.thread.id === selectedThreadId
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-blue-200 hover:bg-blue-50/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-gray-900 line-clamp-1">
                      {formatThreadTitle(entry)}
                    </p>
                    <p className="text-xs text-gray-500 line-clamp-1">{formatContactDetails(entry)}</p>
                  </div>
                  {entry.thread.unreadForAdmin > 0 && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                      {entry.thread.unreadForAdmin}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-gray-400">
                  {new Date(entry.thread.updatedAt).toLocaleString('ru-RU', {
                    dateStyle: 'short',
                    timeStyle: 'short'
                  })}
                </p>
              </button>
            ))}
          </div>
        </aside>

        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm min-h-[500px] flex flex-col">
          {!selectedThread ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-gray-500">
              <MessageSquare className="h-10 w-10 text-blue-400" />
              <p>Выберите обращение слева, чтобы увидеть переписку.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                <div className="min-w-0">
                  <p className="text-lg font-semibold text-gray-900">{formatThreadTitle(selectedThread)}</p>
                  <p className="text-sm text-gray-500">{formatContactDetails(selectedThread)}</p>
                  <p className="mt-1 text-xs text-gray-400">
                    Оператор: {selectedThread.thread.agentAlias}
                  </p>
                  {selectedThread.thread.ratingScore && (
                    <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-yellow-50 px-2 py-0.5 text-xs font-semibold text-yellow-600">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {selectedThread.thread.ratingScore}/5
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-2 text-sm text-gray-600">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                        selectedThread.thread.status === 'closed'
                          ? 'bg-gray-100 text-gray-600'
                          : 'bg-green-50 text-green-700'
                      }`}
                    >
                      {selectedThread.thread.status === 'closed' ? 'Закрыто' : 'Открыто'}
                    </span>
                    {selectedThread.thread.status === 'open' ? (
                      <button
                        type="button"
                        onClick={() => handleCloseThread(selectedThread.thread.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-700 transition hover:border-red-200 hover:text-red-600"
                      >
                        <ShieldAlert className="h-4 w-4" />
                        Закрыть
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleDeleteThread}
                        disabled={isDeletingThread}
                        className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-700 transition hover:border-red-200 hover:text-red-600 disabled:opacity-60"
                      >
                        <Trash2 className="h-4 w-4" />
                        {isDeletingThread ? 'Удаляем…' : 'Удалить'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={selectedThread.thread.folderId ?? 'none'}
                      onChange={event => handleAssignFolder(event.target.value)}
                      className="rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-700 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="none">Без папки</option>
                      {folders.map(folder => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-2 text-gray-500">
                      <input
                        type="checkbox"
                        checked={threadMuted}
                        onChange={handleToggleMute}
                        disabled={muteUpdating}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      Без уведомлений
                    </label>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
                  <span>Заметка оператора</span>
                  <button
                    type="button"
                    onClick={handleSaveNote}
                    disabled={isSavingNote}
                    className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1 text-[11px] font-semibold text-gray-600 hover:border-blue-200 hover:text-blue-600 disabled:opacity-60"
                  >
                    {isSavingNote ? 'Сохраняем…' : 'Сохранить'}
                  </button>
                </div>
                <textarea
                  value={noteValue}
                  onChange={event => setNoteValue(event.target.value)}
                  rows={3}
                  className="mt-2 w-full resize-none rounded-2xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                  placeholder="Добавьте заметку для команды…"
                />
                <div className="mt-1 text-[11px] text-gray-400">
                  {selectedThread.thread.adminNoteUpdatedAt
                    ? `Обновлено ${new Date(selectedThread.thread.adminNoteUpdatedAt).toLocaleString('ru-RU')}`
                    : 'Заметка видна только администраторам'}
                </div>
                {noteStatus && (
                  <p
                    className={`mt-1 text-xs ${noteStatus === 'Заметка сохранена' ? 'text-green-600' : 'text-red-600'}`}
                  >
                    {noteStatus}
                  </p>
                )}
              </div>

              <div className="mt-4 relative flex-1 min-h-0">
                <div className="h-full overflow-y-auto overscroll-contain space-y-3 px-1 pb-6" style={{ WebkitOverflowScrolling: 'touch' }}>
                  {messagesLoading && (
                    <div className="flex h-40 items-center justify-center text-sm text-gray-500">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Загружаем переписку…
                    </div>
                  )}
                  {messagesError && (
                    <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {messagesError}
                    </div>
                  )}
                  {!messagesLoading && !messages.length && (
                    <div className="text-center text-sm text-gray-500">
                      Сообщений ещё нет — ответьте клиенту первыми.
                    </div>
                  )}
                  {formattedMessages.map(message => {
                    const isAdmin = message.sender === 'admin';
                    const isSystem = message.sender === 'system';
                    const alignment = isSystem ? 'items-center' : isAdmin ? 'items-end' : 'items-start';
                    const bubbleClass = isSystem
                      ? 'bg-amber-50 text-amber-900 border border-amber-200 text-xs'
                      : isAdmin
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-800';
                    const isEditable = !isSystem;
                    return (
                      <div
                        key={message.id}
                        className={`flex flex-col ${alignment}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${bubbleClass}`}
                        >
                          <p>{message.text}</p>
                        </div>
                        <span className="mt-1 text-xs text-gray-400">{message.time}</span>
                        {isEditable ? (
                          <div className="mt-1 flex items-center gap-2 text-xs text-gray-400">
                            <button
                              type="button"
                              onClick={() => handleEditMessage(message.id, message.text)}
                              className="inline-flex items-center gap-1 text-gray-500 hover:text-blue-600"
                            >
                              <PencilLine className="h-3.5 w-3.5" />
                              Редактировать
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {selectedThread.thread.status === 'closed' && (
                <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                  Диалог закрыт. Клиент получил уведомление и приглашение оценить работу оператора.
                </div>
              )}

              <form onSubmit={handleSendReply} className="mt-4 border-t border-gray-100 pt-4">
                {editingMessageId && (
                  <div className="mb-2 flex items-center justify-between rounded-xl bg-yellow-50 px-3 py-2 text-xs text-yellow-800">
                    <span>Редактирование сообщения</span>
                    <button type="button" onClick={cancelEdit} className="inline-flex items-center gap-1 text-yellow-700">
                      <X className="h-3.5 w-3.5" />
                      Отмена
                    </button>
                  </div>
                )}
                <textarea
                  value={editingMessageId ? editingText : replyValue}
                  onChange={event => (editingMessageId ? setEditingText(event.target.value) : setReplyValue(event.target.value))}
                  placeholder={editingMessageId ? 'Измените текст…' : 'Ответьте клиенту…'}
                  rows={3}
                  disabled={!editingMessageId && selectedThread.thread.status === 'closed'}
                  className="w-full resize-none rounded-2xl border border-gray-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
                />
                <div className="mt-3 flex items-center justify-between">
                  <p className="text-xs text-gray-400">
                    {editingMessageId
                      ? 'Изменение существующего сообщения'
                      : selectedThread.thread.status === 'closed'
                        ? 'Обращение закрыто'
                        : 'Ответ увидит клиент в виджете LiveSupport.'}
                  </p>
                  <button
                    type="submit"
                    disabled={
                      !(editingMessageId ? editingText.trim() : replyValue.trim()) ||
                      isSending ||
                      (!editingMessageId && selectedThread.thread.status === 'closed')
                    }
                    className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    {isSending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingMessageId ? 'Сохранить' : 'Отправить'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
