import { FormEvent, useState } from 'react';
import { supportApi } from '../lib/api';

interface FieldErrors {
  name?: string;
  telegram?: string;
  email?: string;
  message?: string;
  contact?: string;
}

export function ContactForm() {
  const [name, setName] = useState('');
  const [telegram, setTelegram] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [serverMessage, setServerMessage] = useState<string>('');
  const maxMessageLength = 250;

  const validate = (): boolean => {
    const nextErrors: FieldErrors = {};

    if (telegram && !/^@?[A-Za-z0-9_]{5,}$/u.test(telegram)) {
      nextErrors.telegram = 'Укажите корректный Telegram (@username).';
    }

    if (email && !/^\S+@\S+\.\S+$/u.test(email)) {
      nextErrors.email = 'Укажите корректный email.';
    }

    if (!telegram && !email) {
      nextErrors.contact = 'Нужен хотя бы один способ связи: Telegram или email.';
    }

    if (!message.trim()) {
      nextErrors.message = 'Введите сообщение.';
    } else if (message.length > maxMessageLength) {
      nextErrors.message = 'Сообщение не должно превышать 250 символов.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitted(false);

    try {
      const response = await supportApi.contact({
        name: name.trim(),
        telegram: telegram.trim() || undefined,
        email: email.trim() || undefined,
        message: message.trim()
      });
      setServerMessage(response.message);
      setSubmitted(true);
      setName('');
      setTelegram('');
      setEmail('');
      setMessage('');
      setErrors({});
    } catch (error) {
      console.error('[support] contact form failed', error);
      setSubmitError(error instanceof Error ? error.message : 'Не удалось отправить сообщение. Попробуйте позже.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const messageCount = `${message.length}/${maxMessageLength}`;

  return (
    <div
      id="contacts"
      data-nav-key="contacts"
      className="bg-white rounded-2xl shadow-lg p-6 w-full scroll-mt-40 sm:scroll-mt-32 lg:scroll-mt-24 h-full flex flex-col"
      aria-labelledby="contact-form-subheading"
    >
      <h2 id="contact-form-subheading" className="text-2xl font-bold text-gray-900 mb-1">
        У вас есть предложения или советы?
      </h2>
      <p className="text-gray-600 mb-6">Мы ждём вашего сообщения</p>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 flex-1">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">
            Имя
          </label>
          <input
            type="text"
            value={name}
            onChange={event => setName(event.target.value)}
            autoComplete="name"
            className="w-full rounded-xl border border-gray-300 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Как к вам обращаться"
          />
          {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name}</p>}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Телеграм
            </label>
            <input
              type="text"
              value={telegram}
              onChange={event => setTelegram(event.target.value)}
              placeholder="@astrumbit"
              className="w-full rounded-xl border border-gray-300 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            {errors.telegram && <p className="mt-1 text-sm text-red-600">{errors.telegram}</p>}
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="w-full rounded-xl border border-gray-300 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            {errors.email && <p className="mt-1 text-sm text-red-600">{errors.email}</p>}
          </div>
        </div>

        {errors.contact && <p className="text-sm text-red-600">{errors.contact}</p>}

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">
            Сообщение
          </label>
          <textarea
            value={message}
            onChange={event => setMessage(event.target.value)}
            maxLength={maxMessageLength}
            rows={4}
            className="w-full rounded-xl border border-gray-300 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            placeholder="Опишите вашу идею или вопрос"
          />
          <div className="mt-1 flex items-center justify-between text-sm text-gray-500">
            {errors.message ? <span className="text-red-600">{errors.message}</span> : <span>&nbsp;</span>}
            <span>{messageCount}</span>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            className="w-full md:w-auto px-6 py-3 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            disabled={!message.trim() || message.length > maxMessageLength || isSubmitting}
          >
            {isSubmitting ? 'Отправляем…' : 'Отправить'}
          </button>
        </div>

        {submitError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">
            {submitError}
          </div>
        )}

        {submitted && !submitError && (
          <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">
            {serverMessage || 'Спасибо! Мы получили ваше сообщение.'}
          </div>
        )}
      </form>
    </div>
  );
}
