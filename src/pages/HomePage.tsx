import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Banners } from '../components/Banners';
import { ContactForm } from '../components/ContactForm';
import { Converter } from '../components/Converter';
import { LimitsSummary } from '../components/LimitsSummary';
import { Markets } from '../components/markets/Markets';
import { RequestModal } from '../components/RequestModal';
import { SuccessModal } from '../components/SuccessModal';
import type { ConversionPayload } from '../types/token';

const HERO_STEPS = [
  'Выберите направление и укажите сумму обмена.',
  'Заполните данные и подтвердите заявку.',
  'Получите статус внутри кабинета и завершите обмен.',
];

const QUOTE_TTL_SECONDS = Math.max(
  Number.parseInt(import.meta.env.VITE_QUOTE_TTL_MS ?? '60000', 10) / 1000,
  1
);

export function HomePage() {
  const location = useLocation();
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [conversion, setConversion] = useState<ConversionPayload | null>(null);
  const [paymentAddress, setPaymentAddress] = useState('');
  const [isConverterExpanded, setConverterExpanded] = useState(false);

  const handleExchange = (payload: ConversionPayload) => {
    setConversion(payload);
    setPaymentAddress('');
    setRequestModalOpen(true);
  };

  const handleSuccess = (nextPaymentAddress: string) => {
    setPaymentAddress(nextPaymentAddress);
    setRequestModalOpen(false);
    setSuccessModalOpen(true);
  };

  const handleCloseSuccess = () => {
    setSuccessModalOpen(false);
    setConversion(null);
    setPaymentAddress('');
  };

  const lastHashRef = useRef<string | null>(null);

  useEffect(() => {
    if (!location.hash) {
      lastHashRef.current = null;
      return;
    }

    if (lastHashRef.current === location.hash) {
      return;
    }
    lastHashRef.current = location.hash;

    let raf1 = 0;
    let raf2 = 0;
    const scroll = () => {
      const selector = location.hash;
      const byId = document.querySelector(selector) as HTMLElement | null;
      const byData = document.querySelector(
        `[data-nav-key="${selector.slice(1)}"]`
      ) as HTMLElement | null;
      const target = byId ?? byData;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(scroll);
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [location.hash]);

  return (
    <>
      <div className="max-w-7xl mx-auto px-4 py-12 lg:py-16 space-y-12">
        <div className="grid gap-10 lg:grid-cols-2 items-start lg:items-stretch">
          <section className="min-w-0 h-full self-stretch flex flex-col justify-between max-w-xl lg:max-w-lg">
            <div className="flex flex-col gap-8">
              <div className="space-y-3">
                <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 leading-tight">
                  Ваши средства двигаются быстро, а условия остаются прозрачными
                </h2>
                <p className="text-gray-600 text-base lg:text-lg">
                  С 2020 года помогаем превращать сложные финтех-процессы в простой ежедневный инструмент
                </p>
              </div>

              <div className="rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-blue-50/60 p-6 shadow-sm">
                <h3 className="text-base font-semibold text-blue-900">Как проходит обмен</h3>
                <ol className="mt-4 space-y-3 text-sm text-blue-900/80">
                  {HERO_STEPS.map((step, index) => (
                    <li key={step} className="flex items-start gap-3">
                      <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div
              className={`overflow-hidden transition-all duration-300 ${
                isConverterExpanded ? 'max-h-[320px] opacity-100' : 'max-h-0 opacity-0'
              }`}
              aria-hidden={!isConverterExpanded}
            >
              <div
                className={`mt-6 rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-amber-50/70 p-6 text-sm text-amber-900 shadow-sm ${
                  isConverterExpanded ? 'translate-y-0' : '-translate-y-3'
                } transition-transform duration-300`}
                role="status"
                aria-live="polite"
              >
                <h3 className="text-base font-semibold text-amber-900">
                  Будьте внимательны: курс фиксируем на {QUOTE_TTL_SECONDS} сек.
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-amber-800">
                  <li>Отправьте средства до завершения таймера — сумма «К получению» сохранится.</li>
                  <li>По истечении времени обновите курс, чтобы получить актуальный расчёт.</li>
                  <li>Комиссия сети списывается отдельно — учитывайте её при переводе.</li>
                </ul>
              </div>
            </div>
          </section>
          <section
            id="exchange"
            data-nav-key="exchange"
            className="scroll-mt-40 sm:scroll-mt-32 lg:scroll-mt-24 min-w-0 flex flex-col h-full self-stretch lg:col-start-2"
          >
            <div className="flex flex-col gap-6 lg:flex-1">
              <Converter
                onExchange={handleExchange}
                onExpandChange={setConverterExpanded}
              />
            </div>
          </section>
        </div>
        <Banners />
        <Markets />
      </div>
      <div className="max-w-7xl mx-auto px-4 pb-12 lg:pb-16">
        <div className="grid gap-10 lg:grid-cols-2 items-start lg:items-stretch">
          <LimitsSummary />
          <div className="lg:col-start-2">
            <ContactForm />
          </div>
        </div>
      </div>

      <RequestModal
        isOpen={requestModalOpen}
        onClose={() => {
          setRequestModalOpen(false);
          setConversion(null);
        }}
        conversion={conversion}
        onSuccess={handleSuccess}
      />

      <SuccessModal
        isOpen={successModalOpen}
        onClose={handleCloseSuccess}
        conversion={conversion}
        paymentAddress={paymentAddress}
      />

      {/* LiveSupport rendered at App level */}
    </>
  );
}
