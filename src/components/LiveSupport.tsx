import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowDown, MessageCircle, SendHorizontal, Star, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supportApi } from '../lib/api';
import type { SupportMessage, SupportThread } from '../types/support';

const POLL_INTERVAL_MS = 5000;
const RATING_STARS = [1, 2, 3, 4, 5];
const DEFAULT_AGENT_NAME = 'Служба поддержки';
const THREAD_STORAGE_KEY = 'support:current_thread_id';

export function LiveSupport() {
  const { user, accessToken } = useAuth();
  const isAuthorized = Boolean(user && accessToken);
  const [isOpen, setIsOpen] = useState(false);
  const [thread, setThread] = useState<SupportThread | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isThreadLoading, setThreadLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState('');
  const [isRatingSubmitting, setRatingSubmitting] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [ratingSuccess, setRatingSuccess] = useState(false);
  const [composerHeight, setComposerHeight] = useState(0);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const isBodyLockedRef = useRef(false);
  const lastMessageAtRef = useRef<string | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const activeThreadIdRef = useRef<string | null>(null);
  const wasOpenRef = useRef(false);
  const composerRef = useRef<HTMLFormElement | null>(null);

  const unreadCount = isOpen ? 0 : thread?.unreadForUser ?? 0;
  const agentLabel = thread?.agentAlias ?? DEFAULT_AGENT_NAME;
  const isThreadClosed = thread?.status === 'closed';
  const ratingSubmitted = Boolean(thread?.ratingScore);
  const showRatingForm = isThreadClosed && !ratingSubmitted;
  const showRatingThanks = ratingSubmitted || ratingSuccess;

  const scheduleScrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    if (!viewportRef.current) return;
    viewportRef.current.scrollTo({
      top: viewportRef.current.scrollHeight,
      behavior
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current || isNearBottom) {
      scheduleScrollToBottom(wasOpenRef.current ? 'smooth' : 'auto');
    }
    wasOpenRef.current = true;
  }, [messages, isOpen, isNearBottom, scheduleScrollToBottom]);

  useEffect(() => {
    if (!isOpen || isBodyLockedRef.current) return;
    const body = document.body;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width
    };
    const scrollY = window.scrollY;
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';
    isBodyLockedRef.current = true;
    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.width = previous.width;
      window.scrollTo(0, scrollY);
      isBodyLockedRef.current = false;
    };
  }, [isOpen]);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const handleScroll = () => {
      const threshold = 48;
      const { scrollHeight, scrollTop, clientHeight } = node;
      setIsNearBottom(scrollHeight - (scrollTop + clientHeight) < threshold);
    };
    handleScroll();
    node.addEventListener('scroll', handleScroll);
    return () => node.removeEventListener('scroll', handleScroll);
  }, [messages.length, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const overlay = overlayRef.current;
    if (!overlay) return;

    const handleWheel = (event: WheelEvent) => {
      if (viewportRef.current?.contains(event.target as Node)) {
        return;
      }
      event.preventDefault();
      viewportRef.current?.scrollBy({ top: event.deltaY, behavior: 'auto' });
    };

    let lastTouchY: number | null = null;
    const handleTouchStart = (event: TouchEvent) => {
      if (viewportRef.current?.contains(event.target as Node)) {
        lastTouchY = null;
        return;
      }
      lastTouchY = event.touches[0]?.clientY ?? null;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (viewportRef.current?.contains(event.target as Node)) {
        return;
      }
      if (lastTouchY == null) {
        return;
      }
      const currentY = event.touches[0]?.clientY ?? lastTouchY;
      const deltaY = lastTouchY - currentY;
      viewportRef.current?.scrollBy({ top: deltaY, behavior: 'auto' });
      lastTouchY = currentY;
      event.preventDefault();
    };

    overlay.addEventListener('wheel', handleWheel, { passive: false });
    overlay.addEventListener('touchstart', handleTouchStart, { passive: false });
    overlay.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => {
      overlay.removeEventListener('wheel', handleWheel);
      overlay.removeEventListener('touchstart', handleTouchStart);
      overlay.removeEventListener('touchmove', handleTouchMove);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setComposerHeight(0);
      return;
    }
    const node = composerRef.current;
    if (!node) {
      setComposerHeight(0);
      return;
    }
    const updateHeight = () => setComposerHeight(node.offsetHeight);
    updateHeight();
    const ro =
      typeof window !== 'undefined' && 'ResizeObserver' in window
        ? new ResizeObserver(() => updateHeight())
        : null;
    ro?.observe(node);
    window.addEventListener('resize', updateHeight);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateHeight);
    };
  }, [isOpen, chatError, showRatingForm, showRatingThanks]);


  // Keyboard scrolling when viewport is focused
  const handleViewportKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const step = 40;
    const page = Math.max(80, Math.floor(viewport.clientHeight * 0.9));
    switch (event.key) {
      case 'ArrowDown':
        viewport.scrollBy({ top: step, behavior: 'auto' });
        event.preventDefault();
        break;
      case 'ArrowUp':
        viewport.scrollBy({ top: -step, behavior: 'auto' });
        event.preventDefault();
        break;
      case 'PageDown':
        viewport.scrollBy({ top: page, behavior: 'auto' });
        event.preventDefault();
        break;
      case 'PageUp':
        viewport.scrollBy({ top: -page, behavior: 'auto' });
        event.preventDefault();
        break;
      case 'Home':
        viewport.scrollTo({ top: 0, behavior: 'auto' });
        event.preventDefault();
        break;
      case 'End':
        viewport.scrollTo({ top: viewport.scrollHeight, behavior: 'auto' });
        event.preventDefault();
        break;
      default:
        break;
    }
  }, []);

  useEffect(() => {
    activeThreadIdRef.current = thread?.id ?? null;
  }, [thread?.id]);

  const syncThread = useCallback(
    async (targetThreadId?: string) => {
      if (!accessToken) return null;
      const effectiveId = targetThreadId ?? thread?.id;
      if (!effectiveId) return null;
      try {
        const response = await supportApi.getThread(accessToken, effectiveId);
        setThread(prev => {
          if (!prev || prev.id !== response.thread.id) {
            return response.thread;
          }
          return { ...prev, ...response.thread };
        });
        return response.thread;
      } catch (error) {
        console.warn('[support] sync thread failed', error);
        return null;
      }
    },
    [accessToken, thread?.id]
  );

  const markThreadAsRead = useCallback(async () => {
    if (!thread?.id || !accessToken) return;
    try {
      const response = await supportApi.markThreadRead(accessToken, thread.id);
      setThread(response.thread);
    } catch (error) {
      console.warn('[support] mark read failed', error);
    }
  }, [accessToken, thread?.id]);

  const mergeMessages = useCallback(
    (incoming: SupportMessage[]) => {
      if (!incoming.length) {
        return;
      }
      setMessages(prev => {
        const byId = new Map(prev.map(message => [message.id, message] as const));
        let changed = false;
        const next = [...prev];
        incoming.forEach(message => {
          const existing = byId.get(message.id);
            if (existing) {
              if (existing.text !== message.text) {
                const index = next.findIndex(item => item.id === message.id);
                if (index !== -1) {
                  next[index] = { ...existing, text: message.text, editedAt: message.editedAt ?? existing.editedAt ?? null };
                  changed = true;
                }
              }
          } else {
            next.push(message);
            changed = true;
          }
        });
        if (!changed) {
          return prev;
        }
        return next.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      });
      const latest = incoming[incoming.length - 1]?.createdAt ?? null;
      if (latest) {
        lastMessageAtRef.current = latest;
        setThread(prev => (prev ? { ...prev, updatedAt: latest, lastMessageAt: latest } : prev));
      }
      const hasClosed = incoming.some(message => message.kind === 'closed');
      if (hasClosed) {
        setThread(prev => (prev ? { ...prev, status: 'closed' } : prev));
      }
      if (isOpen && incoming.some(message => message.sender !== 'user') && isNearBottom) {
        void markThreadAsRead();
      }
    },
    [isOpen, markThreadAsRead, isNearBottom]
  );

  const fetchMessages = useCallback(
    async (options: { initial?: boolean } = {}) => {
      if (!thread?.id || !accessToken) return;
      const requestThreadId = thread.id;
      try {
        const since = options.initial ? null : lastMessageAtRef.current;
        const response = await supportApi.getMessages(
          accessToken,
          requestThreadId,
          since ? { since } : {}
        );
        if (activeThreadIdRef.current !== requestThreadId) {
          return;
        }
        mergeMessages(response.messages);
        void syncThread(requestThreadId);
      } catch (error) {
        if (options.initial) {
          setChatError(error instanceof Error ? error.message : 'Не удалось загрузить чат.');
        } else if (activeThreadIdRef.current === requestThreadId) {
          console.warn('[support] refresh messages failed', error);
        }
      }
    },
    [accessToken, thread?.id, mergeMessages, syncThread]
  );

  const fetchMessagesRef = useRef(fetchMessages);
  useEffect(() => {
    fetchMessagesRef.current = fetchMessages;
  }, [fetchMessages]);

  const initializeThread = useCallback(async () => {
    if (!isAuthorized || !accessToken) {
      return;
    }
    setThreadLoading(true);
    setChatError(null);
    try {
      const savedId = window.localStorage.getItem(THREAD_STORAGE_KEY);
      if (savedId) {
        try {
          const existing = await supportApi.getThread(accessToken, savedId);
          if (existing.thread.status !== 'closed') {
            setThread(existing.thread);
            lastMessageAtRef.current = null;
            setMessages([]);
            return;
          }
          window.localStorage.removeItem(THREAD_STORAGE_KEY);
        } catch (error) {
          console.warn('[support] saved thread unavailable', error);
          window.localStorage.removeItem(THREAD_STORAGE_KEY);
        }
      }
      const response = await supportApi.ensureThread(accessToken);
      setThread(response.thread);
      window.localStorage.setItem(THREAD_STORAGE_KEY, response.thread.id);
      lastMessageAtRef.current = null;
      setMessages([]);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Не удалось подключиться к поддержке.');
    } finally {
      setThreadLoading(false);
    }
  }, [accessToken, isAuthorized, syncThread]);

  useEffect(() => {
    if (!isAuthorized) {
      setThread(null);
      setMessages([]);
      lastMessageAtRef.current = null;
      return;
    }
    if (thread) {
      return;
    }
    void initializeThread();
  }, [isAuthorized, thread, initializeThread]);

  useEffect(() => {
    if (!thread?.id || !accessToken) {
      return;
    }
    lastMessageAtRef.current = null;
    setMessages([]);
    setChatError(null);
    const fetch = fetchMessagesRef.current;
    if (!fetch) {
      return;
    }
    void (async () => {
      try {
        await fetch({ initial: true });
      } catch {
        // ignore, fetch already handles errors
      }
    })();
  }, [thread?.id, accessToken]);

  useEffect(() => {
    if (!thread?.id || !accessToken) return;
    const interval = window.setInterval(() => {
      void fetchMessages();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [thread?.id, accessToken, fetchMessages]);

  useEffect(() => {
    if (isOpen && (thread?.unreadForUser ?? 0) > 0) {
      void markThreadAsRead();
    }
  }, [isOpen, thread?.unreadForUser, markThreadAsRead]);

  useEffect(() => {
    setRatingError(null);
    setRatingSuccess(false);
    setRatingValue(5);
    setRatingComment('');
  }, [thread?.id]);

  const openChat = () => {
    setIsOpen(true);
  };

  const closeChat = () => {
    setIsOpen(false);
  };

  const handleSendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!thread?.id || !accessToken) return;
    const text = inputValue.trim();
    if (!text) return;
    setIsSending(true);
    setChatError(null);
    try {
      const response = await supportApi.sendMessage(accessToken, thread.id, text);
      mergeMessages([response.message]);
      setInputValue('');
      if (response.thread && response.thread.id !== thread.id) {
        activeThreadIdRef.current = response.thread.id;
        setThread(response.thread);
        window.localStorage.setItem(THREAD_STORAGE_KEY, response.thread.id);
      }
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Не удалось отправить сообщение.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmitRating = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!thread?.id || !accessToken) return;
    setRatingSubmitting(true);
    setRatingError(null);
    try {
      const response = await supportApi.rateThread(accessToken, thread.id, {
        score: ratingValue,
        comment: ratingComment.trim() || undefined
      });
      setThread(response.thread);
      setRatingSuccess(true);
    } catch (error) {
      setRatingError(error instanceof Error ? error.message : 'Не удалось отправить оценку.');
    } finally {
      setRatingSubmitting(false);
    }
  };

  const handleStartNewChat = () => {
    if (!isAuthorized) {
      handleGuestAction('register');
      return;
    }
    lastMessageAtRef.current = null;
    setMessages([]);
    setThread(null);
    window.localStorage.removeItem(THREAD_STORAGE_KEY);
    setChatError(null);
    setRatingSuccess(false);
  };

  const handleGuestAction = (action: 'login' | 'register') => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(action === 'login' ? 'ui:open-login' : 'ui:open-register'));
  };

  const formattedMessages = useMemo(
    () =>
      messages.map(message => ({
        ...message,
        time: new Date(message.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        })
      })),
    [messages]
  );

  return (
    <>
      <button
        type="button"
        onClick={openChat}
        className="fixed bottom-20 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg hover:bg-blue-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500 sm:bottom-6"
        aria-label="Открыть чат поддержки"
      >
        <MessageCircle className="h-6 w-6" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 rounded-full bg-red-500 px-2 py-0.5 text-xs font-semibold">
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div ref={overlayRef} className="fixed inset-0 z-50 flex items-end justify-end p-4">
          <div
            role="dialog"
            aria-modal="true"
            data-open={isOpen}
            className="pointer-events-auto w-[min(92vw,380px)] sm:w-[380px] h-[70vh] sm:h-[640px] max-h-[calc(100vh-2rem)] rounded-[28px] ring-1 ring-gray-200 bg-white p-2 shadow-xl transition-all duration-200 ease-out opacity-0 data-[open=true]:opacity-100"
          >
            <div className="flex h-full flex-col rounded-2xl bg-white shadow-md overflow-hidden">
              <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
                <div>
                  <p className="text-sm font-semibold text-gray-900">{agentLabel}</p>
                  <p className="text-xs text-gray-500">
                    {isThreadClosed ? 'Диалог закрыт' : 'Онлайн поддержка'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {thread && (
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        isThreadClosed ? 'bg-gray-100 text-gray-600' : 'bg-green-50 text-green-700'
                      }`}
                    >
                      {isThreadClosed ? 'Закрыто' : 'Открыто'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={closeChat}
                    className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
                    aria-label="Закрыть чат"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {!isAuthorized ? (
                <div className="px-5 py-6 space-y-4">
                  <h3 className="text-lg font-semibold text-gray-900">Нужна помощь?</h3>
                  <p className="text-sm text-gray-600">
                    Войдите в аккаунт, чтобы вести диалог с командой поддержки, или используйте контактную форму на странице.
                  </p>
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => handleGuestAction('login')}
                      className="w-full rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 hover:border-blue-300 hover:text-blue-700 transition-colors"
                    >
                      Войти
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGuestAction('register')}
                      className="w-full rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
                    >
                      Регистрация
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 flex-col min-h-0">
                  <div className="relative flex flex-1 min-h-0 flex-col">
                    <div
                      ref={viewportRef}
                      className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-4"
                      style={{
                        WebkitOverflowScrolling: 'touch',
                        touchAction: 'auto',
                        paddingBottom: `calc(${Math.max(composerHeight + 24, 64)}px + env(safe-area-inset-bottom))`,
                        scrollPaddingBottom: `calc(${Math.max(composerHeight + 48, 96)}px + env(safe-area-inset-bottom))`
                      }}
                      role="log"
                      tabIndex={0}
                      onKeyDown={handleViewportKeyDown}
                      aria-live="polite"
                    >
                      {isThreadLoading && (
                        <div className="flex h-full items-center justify-center text-sm text-gray-500">
                          Подключаем чат…
                        </div>
                      )}
                      {!isThreadLoading && formattedMessages.length === 0 && (
                        <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-gray-500">
                          <p>Напишите нам, чтобы начать диалог.</p>
                        </div>
                      )}
                      {formattedMessages.map(message => {
                        const isUser = message.sender === 'user';
                        const isSystem = message.sender === 'system';
                        const alignment = isSystem ? 'items-center' : isUser ? 'items-end' : 'items-start';
                        const bubbleClass = isSystem
                          ? 'bg-amber-50 text-amber-900 border border-amber-100 text-xs'
                          : isUser
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-50 text-gray-800 border border-gray-200';
                        return (
                          <div
                            key={message.id}
                            className={`flex flex-col ${alignment}`}
                          >
                            <div className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${bubbleClass}`}>
                              <p>{message.text}</p>
                            </div>
                            <span className="mt-1 text-xs text-gray-400">{message.time}</span>
                          </div>
                        );
                      })}
                    </div>
                    {!isNearBottom && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!viewportRef.current) return;
                          scheduleScrollToBottom('smooth');
                          void markThreadAsRead();
                        }}
                        className="pointer-events-auto absolute bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-6 inline-flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg transition hover:bg-blue-700"
                        aria-label="Прокрутить к последнему сообщению"
                      >
                        <ArrowDown className="h-4 w-4" />
                        Вниз
                      </button>
                    )}
                  </div>

                  {chatError && (
                    <div className="mx-5 mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600">
                      {chatError}
                    </div>
                  )}

                  {showRatingThanks && (
                    <div className="mx-5 mb-3 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                      Спасибо за обратную связь!
                    </div>
                  )}

                  {showRatingForm && (
                    <form className="mx-5 mb-3 rounded-2xl border border-gray-200 px-4 py-4" onSubmit={handleSubmitRating}>
                      <p className="text-sm font-semibold text-gray-900 mb-2">
                        Оцените работу оператора {agentLabel}
                      </p>
                      <div className="flex items-center gap-1 mb-3">
                        {RATING_STARS.map(star => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingValue(star)}
                            className={`rounded-full p-1 ${star <= ratingValue ? 'text-yellow-500' : 'text-gray-300'}`}
                            aria-label={`Поставить оценку ${star}`}
                          >
                            <Star className="h-5 w-5 fill-current" />
                          </button>
                        ))}
                      </div>
                      <textarea
                        value={ratingComment}
                        onChange={event => setRatingComment(event.target.value)}
                        rows={2}
                        placeholder="Поделитесь впечатлением (необязательно)"
                        className="w-full resize-none rounded-2xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                      {ratingError && <p className="mt-2 text-xs text-red-600">{ratingError}</p>}
                      <div className="mt-3 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={handleStartNewChat}
                          className="text-xs font-semibold text-gray-500 hover:text-blue-600 transition-colors"
                        >
                          Новый чат
                        </button>
                        <button
                          type="submit"
                          disabled={isRatingSubmitting}
                          className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                        >
                          {isRatingSubmitting ? 'Отправляем…' : 'Отправить оценку'}
                        </button>
                      </div>
                    </form>
                  )}

                  <form
                    ref={composerRef}
                    className="border-t border-gray-200 px-5 py-4 sticky bottom-0 bg-white"
                    onSubmit={handleSendMessage}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        value={inputValue}
                        onChange={event => setInputValue(event.target.value)}
                        placeholder={isThreadLoading ? 'Подключение...' : 'Напишите сообщение…'}
                        disabled={!thread || isThreadLoading}
                        className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:cursor-not-allowed disabled:bg-gray-100"
                      />
                      <button
                        type="submit"
                        disabled={!inputValue.trim() || isSending || !thread}
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                        aria-label="Отправить сообщение"
                      >
                        <SendHorizontal className="h-5 w-5" />
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
