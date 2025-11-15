import { X, CheckCircle, Copy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ConversionPayload } from '../types/token';
import { Modal } from './ui/Modal';

interface SuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversion: ConversionPayload | null;
  paymentAddress: string;
}

export function SuccessModal({ isOpen, onClose, conversion, paymentAddress }: SuccessModalProps) {
  const [copied, setCopied] = useState(false);

  const paymentNetwork = useMemo(() => {
    if (!conversion) return '';
    return `${conversion.from.symbol} • ${conversion.from.networkLabel}`;
  }, [conversion]);

  const hasPaymentAddress = Boolean(paymentAddress);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
    }
  }, [isOpen]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(paymentAddress);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  if (!isOpen || !conversion) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="success-modal-title"
      className="bg-white rounded-2xl shadow-lg w-full max-w-md p-6"
    >
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <CheckCircle className="w-8 h-8 text-green-500" />
          <h2 id="success-modal-title" className="text-2xl font-bold text-gray-900">
            Заявка принята
          </h2>
        </div>
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 rounded-full transition-colors"
          aria-label="Закрыть уведомление"
        >
          <X className="w-6 h-6 text-gray-500" />
        </button>
      </div>

      <div className="space-y-4 mb-6">
        <div className="bg-gray-50 rounded-2xl border border-gray-200 p-4">
          <div className="text-sm text-gray-600 mb-1">Вы отдаёте</div>
          <div className="text-lg font-semibold text-gray-900">
            {conversion.fromAmount} {conversion.from.symbol}{' '}
            <span className="text-xs text-gray-500">({conversion.from.networkLabel})</span>
          </div>
        </div>

        <div className="bg-gray-50 rounded-2xl border border-gray-200 p-4">
          <div className="text-sm text-gray-600 mb-1">Вы получаете</div>
          <div className="text-lg font-semibold text-gray-900">
            {conversion.toAmount} {conversion.to.symbol}{' '}
            <span className="text-xs text-gray-500">({conversion.to.networkLabel})</span>
          </div>
        </div>

        {conversion.quote && (
          <div className="rounded-2xl bg-gray-50 p-4 text-sm text-gray-700 space-y-1 border border-gray-200">
            <div className="flex justify-between">
              <span>Курс</span>
              <span>
                1 {conversion.from.symbol} = {conversion.quote.rate} {conversion.to.symbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Комиссия сервиса</span>
              <span>
                {conversion.quote.serviceFee} {conversion.to.symbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Комиссия сети</span>
              <span>
                {conversion.quote.networkFee} {conversion.to.symbol}
              </span>
            </div>
            <div className="flex justify-between font-semibold text-gray-900 pt-1">
              <span>К получению</span>
              <span>
                {conversion.quote.totalReceive} {conversion.to.symbol}
              </span>
            </div>
          </div>
        )}

        <div className="border-t border-gray-200 pt-4">
          <div className="text-sm font-semibold text-gray-700 mb-3">Переведите сумму на адрес:</div>
          {paymentNetwork && <div className="text-xs text-gray-500 mb-2">Сеть: {paymentNetwork}</div>}
          {hasPaymentAddress ? (
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl border border-blue-100 p-4 relative">
              <code className="text-sm text-gray-800 break-all font-mono block pr-8">{paymentAddress}</code>
              <button
                onClick={handleCopy}
                className="absolute top-3 right-3 p-2 hover:bg-blue-200 rounded-lg transition-colors"
                title="Копировать адрес"
                data-autofocus
              >
                {copied ? (
                  <CheckCircle className="w-5 h-5 text-green-600" />
                ) : (
                  <Copy className="w-5 h-5 text-blue-600" />
                )}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-yellow-50 border border-yellow-200 px-4 py-3 text-sm text-yellow-800">
              Адрес временно недоступен. Свяжитесь с поддержкой AstrumBit для получения реквизитов.
            </div>
          )}
        </div>
      </div>

      <button
        onClick={onClose}
        className="w-full bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 text-white font-bold py-3 rounded-full transition-all shadow-md hover:shadow-lg"
      >
        Закрыть
      </button>
    </Modal>
  );
}
