import { useState, useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';
import { exchangeApi, type ExchangeRequestPayload } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import type { ConversionPayload } from '../types/token';
import { Modal } from './ui/Modal';

const FORM_STORAGE_KEY = 'request:last_form';
const TELEGRAM_REGEX = /^@?[A-Za-z0-9_]{5,}$/;

const normalizeTelegram = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
};

interface RequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversion: ConversionPayload | null;
  onSuccess: (paymentAddress: string) => void;
}

export function RequestModal({
  isOpen,
  onClose,
  conversion,
  onSuccess,
}: RequestModalProps) {
  const { user, accessToken } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [telegram, setTelegram] = useState('');
  const [wallet, setWallet] = useState('');
  const [comments, setComments] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [quoteTimer, setQuoteTimer] = useState<number | null>(null);
  const [conversionSnapshot, setConversionSnapshot] = useState<ConversionPayload | null>(null);
  const [refreshingQuote, setRefreshingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const prefillAppliedRef = useRef(false);
  const isAuthenticated = Boolean(user && accessToken);
  const activeConversion = conversionSnapshot ?? conversion;
  const currentQuoteExpiresAt = activeConversion?.quoteExpiresAt ?? null;

  useEffect(() => {
    if (!isOpen) {
      setFullName('');
      setEmail('');
      setPhone('');
      setTelegram('');
      setWallet('');
      setComments('');
      setError('');
      setQuoteTimer(null);
      setConversionSnapshot(null);
      setRefreshingQuote(false);
      setQuoteError(null);
      prefillAppliedRef.current = false;
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || prefillAppliedRef.current) {
      return;
    }
    if (user) {
      setFullName(prev => prev || user.name?.trim() || '');
      setEmail(user.email ?? '');
      setPhone(prev => prev || user.phone?.trim() || '');
    } else if (typeof window !== 'undefined') {
      try {
        const storedRaw = window.localStorage.getItem(FORM_STORAGE_KEY);
        if (storedRaw) {
          const stored = JSON.parse(storedRaw) as Partial<Record<string, string>>;
          setFullName(prev => prev || stored.fullName || '');
          setEmail(prev => prev || stored.email || '');
          setPhone(prev => prev || stored.phone || '');
          setWallet(prev => prev || stored.wallet || '');
          setComments(prev => prev || stored.comments || '');
          setTelegram(prev => prev || stored.telegram || '');
        }
      } catch {
        // ignore malformed storage
      }
    }
    prefillAppliedRef.current = true;
  }, [isOpen, user]);

  useEffect(() => {
    if (conversion) {
      setConversionSnapshot(conversion);
      setQuoteError(null);
      setRefreshingQuote(false);
    } else {
      setConversionSnapshot(null);
    }
  }, [conversion]);

  useEffect(() => {
    if (!isOpen || user || typeof window === 'undefined') {
      return;
    }
    const payload = {
      fullName,
      email,
      phone,
      wallet,
      comments,
      telegram
    };
    try {
      window.localStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [isOpen, user, fullName, email, phone, wallet, comments, telegram]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setQuoteTimer(null);
      return;
    }
    const expiresAt = currentQuoteExpiresAt;
    if (!expiresAt) {
      setQuoteTimer(null);
      return;
    }
    const updateTimer = () => {
      const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setQuoteTimer(remaining);
    };
    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(interval);
  }, [currentQuoteExpiresAt, isOpen]);

  const refreshQuote = useCallback(async () => {
    const baseConversion = conversionSnapshot ?? conversion;
    if (!baseConversion) {
      setQuoteError('Нет данных для обновления курса.');
      return null;
    }
    const amountNumber = Number(baseConversion.fromAmount);
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      setQuoteError('Сумма обмена указана некорректно.');
      return null;
    }
    setRefreshingQuote(true);
    setQuoteError(null);
    try {
      const response = await exchangeApi.quote({
        from_token: baseConversion.from.symbol,
        from_network: baseConversion.from.networkLabel,
        to_token: baseConversion.to.symbol,
        to_network: baseConversion.to.networkLabel,
        from_amount: amountNumber
      });
      const expiresAt = new Date(response.quote.expiresAt).getTime();
      const updated: ConversionPayload = {
        ...baseConversion,
        toAmount: response.quote.totalReceive,
        quote: {
          rate: response.quote.rate,
          serviceFee: response.quote.serviceFee,
          networkFee: response.quote.networkFee,
          totalReceive: response.quote.totalReceive
        },
        quoteExpiresAt: expiresAt
      };
      setConversionSnapshot(updated);
      setQuoteTimer(Math.ceil(response.quote.ttlMs / 1000));
      return updated;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Не удалось обновить курс.';
      setQuoteError(message);
      return null;
    } finally {
      setRefreshingQuote(false);
    }
  }, [conversion, conversionSnapshot]);

  const validateForm = (): { valid: boolean; telegramValue: string } => {
    const errors: string[] = [];
    const trimmedFullName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const rawTelegram = telegram.trim();
    const normalizedTelegram = rawTelegram ? normalizeTelegram(rawTelegram) : '';
    const trimmedWallet = wallet.trim();

    if (!trimmedFullName) errors.push('ФИО');
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.push('Email');
    }
    if (trimmedPhone && trimmedPhone.length < 3) {
      errors.push('Телефон');
    }
    if (rawTelegram && !TELEGRAM_REGEX.test(rawTelegram)) {
      errors.push('Telegram');
    }
    if (!trimmedPhone && !rawTelegram) {
      errors.push('Телефон или Telegram');
    }
    if (!trimmedWallet) errors.push('Кошелёк');

    if (errors.length > 0) {
      setError(`Проверьте поля: ${errors.join(', ')}`);
      return { valid: false, telegramValue: normalizedTelegram };
    }

    setError('');
    return { valid: true, telegramValue: normalizedTelegram };
  };

  const handleSubmit = async () => {
    const { valid, telegramValue } = validateForm();
    if (!valid || !conversion) return;

    setIsSubmitting(true);
    setError('');

    try {
      let effectiveConversion = conversionSnapshot ?? conversion;
      if (!effectiveConversion) {
        setError('Нет данных для оформления заявки.');
        setIsSubmitting(false);
        return;
      }
      if (isQuoteExpired) {
        const refreshed = await refreshQuote();
        if (!refreshed) {
          setIsSubmitting(false);
          return;
        }
        effectiveConversion = refreshed;
      }

      const trimmedFullName = fullName.trim();
      const trimmedEmail = email.trim();
      const trimmedPhone = phone.trim();
      const trimmedWallet = wallet.trim();
      const trimmedComments = comments.trim();
      const paymentAddress = effectiveConversion.from.depositAddress;
      if (!paymentAddress || paymentAddress === 'Address not available') {
        setError(
          'Нет доступного адреса для выбранной сети. Обратитесь в поддержку.'
        );
        setIsSubmitting(false);
        return;
      }

      const request: ExchangeRequestPayload = {
        from_token: effectiveConversion.from.symbol,
        from_network: effectiveConversion.from.networkLabel,
        from_amount: parseFloat(effectiveConversion.fromAmount) || 0,
        to_token: effectiveConversion.to.symbol,
        to_network: effectiveConversion.to.networkLabel,
        to_amount: parseFloat(effectiveConversion.toAmount) || 0,
        rate: parseFloat(effectiveConversion.quote.rate) || 0,
        service_fee: parseFloat(effectiveConversion.quote.serviceFee) || 0,
        network_fee: parseFloat(effectiveConversion.quote.networkFee) || 0,
        quote_expires_at: effectiveConversion.quoteExpiresAt
          ? new Date(effectiveConversion.quoteExpiresAt).toISOString()
          : undefined,
        full_name: trimmedFullName,
        email: trimmedEmail,
        phone: trimmedPhone,
        telegram: telegramValue || undefined,
        wallet_address: trimmedWallet,
        comments: trimmedComments || undefined,
        payment_address: paymentAddress
      };

      await exchangeApi.create(request, accessToken ?? undefined);

      onSuccess(paymentAddress);
      onClose();
    } catch (err) {
      console.error('Failed to submit request:', err);
      setError(err instanceof Error ? err.message : 'Ошибка отправки заявки. Попробуйте снова.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !conversion) return null;

  const expiresAt = activeConversion?.quoteExpiresAt ?? null;
  const quoteExpiresIn = expiresAt && quoteTimer !== null ? quoteTimer : null;
  const isQuoteExpired = Boolean(expiresAt && quoteTimer !== null && quoteTimer === 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="request-modal-title"
      className="bg-white rounded-2xl shadow-lg max-h-[90vh] overflow-y-auto w-full max-w-md p-6"
    >
      <div className="flex items-center justify-between mb-6">
        <h2 id="request-modal-title" className="text-2xl font-bold text-gray-900">
          Оставить заявку
        </h2>
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 rounded-full transition-colors"
          aria-label="Закрыть форму"
        >
          <X className="w-6 h-6 text-gray-500" />
        </button>
      </div>

      <div className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">
              Вы платите
            </label>
            <input
              type="text"
              value={`${activeConversion?.fromAmount || '0'} ${activeConversion?.from.symbol} (${activeConversion?.from.networkLabel})`}
              readOnly
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-gray-50 text-gray-700"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">
              Вы получаете
            </label>
            <input
              type="text"
              value={`${activeConversion?.toAmount || '0'} ${activeConversion?.to.symbol} (${activeConversion?.to.networkLabel})`}
              readOnly
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-gray-50 text-gray-700"
            />
          </div>

          {activeConversion?.quote && (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 space-y-1">
              <div className="flex justify-between">
                <span>Курс</span>
                <span>
                  1 {activeConversion.from.symbol} = {activeConversion.quote.rate}{' '}
                  {activeConversion.to.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Комиссия сервиса</span>
                <span>
                  {activeConversion.quote.serviceFee} {activeConversion.to.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Комиссия сети</span>
                <span>
                  {activeConversion.quote.networkFee} {activeConversion.to.symbol}
                </span>
              </div>
              <div className="flex justify-between font-medium text-gray-800">
                <span>К получению</span>
                <span>
                  {activeConversion.quote.totalReceive} {activeConversion.to.symbol}
                </span>
              </div>
              {typeof quoteExpiresIn === 'number' && (
                <div className="text-xs text-gray-400 pt-1">
                  Курс активен ещё {quoteExpiresIn} сек.
                </div>
              )}
            </div>
          )}

          <div>
          <label className="block text-sm font-bold text-gray-700 mb-1">
            ФИО <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            placeholder="Иванов Иван Иванович"
            value={fullName}
            onChange={e => setFullName(e.target.value)}
            className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            data-autofocus
          />
        </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">
              Эл. почта <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              placeholder="example@mail.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              readOnly={isAuthenticated}
              className={`w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                isAuthenticated ? 'bg-gray-50 text-gray-500 cursor-not-allowed' : ''
              }`}
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">
              Телефон
            </label>
            <input
              type="tel"
              placeholder="+7 (999) 123-45-67"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">
              Telegram
            </label>
            <input
              type="text"
              placeholder="@username"
              value={telegram}
              onChange={e => setTelegram(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">
              Кошелёк <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Адрес кошелька"
              value={wallet}
              onChange={e => setWallet(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">
              Комментарии
            </label>
            <textarea
              placeholder="Доп. информация"
              value={comments}
              onChange={e => setComments(e.target.value)}
              rows={3}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            />
          </div>

          {(isQuoteExpired || quoteError) && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm">
                  {quoteError ?? 'Курс обновился. Обновите данные перед отправкой заявки.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void refreshQuote();
                  }}
                  disabled={refreshingQuote}
                  className="inline-flex items-center justify-center rounded-full bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:bg-amber-300"
                >
                  {refreshingQuote ? 'Обновляем…' : 'Обновить курс'}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 disabled:from-gray-400 disabled:to-gray-400 text-white font-bold py-3 rounded-full transition-all shadow-md hover:shadow-lg disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Отправка...' : 'Отправить'}
          </button>
        </div>
    </Modal>
  );
}
