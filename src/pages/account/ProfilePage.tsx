import { FormEvent, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AccountSection } from './components/AccountSection';

type SaveState = 'idle' | 'saving' | 'success' | 'error';

export function ProfilePage() {
  const { user, updateProfile, uploadAvatar, removeAvatar } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [status, setStatus] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [avatarStatus, setAvatarStatus] = useState<'idle' | 'uploading'>('idle');
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSuccessMessage, setAvatarSuccessMessage] = useState<string | null>(null);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(user?.name ?? '');
    setPhone(user?.phone ?? '');
    setCompany(user?.company ?? '');
  }, [user]);

  useEffect(() => {
    if (status !== 'success') return;
    const timer = window.setTimeout(() => setStatus('idle'), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Укажите имя или псевдоним.');
      setStatus('error');
      return;
    }

    const trimmedPhone = phone.trim();
    if (trimmedPhone && trimmedPhone.length < 6) {
      setError('Телефон должен содержать минимум 6 символов.');
      setStatus('error');
      return;
    }

    const trimmedCompany = company.trim();
    if (trimmedCompany.length > 160) {
      setError('Название компании слишком длинное (максимум 160 символов).');
      setStatus('error');
      return;
    }

    setStatus('saving');
    setError(null);

    try {
      await updateProfile({
        name: trimmedName,
        phone: trimmedPhone ? trimmedPhone : null,
        company: trimmedCompany ? trimmedCompany : null
      });

      setStatus('success');
    } catch (err) {
      setStatus('error');
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Не удалось сохранить изменения. Попробуйте ещё раз.');
      }
    }
  };

  const handleAvatarChange = async (file: File | undefined) => {
    if (!file) return;
    setAvatarStatus('uploading');
    setAvatarError(null);
    setAvatarSuccessMessage(null);
    try {
      await uploadAvatar(file);
      setAvatarSuccessMessage('Фото профиля обновлено.');
      window.setTimeout(() => setAvatarSuccessMessage(null), 2500);
    } catch (err) {
      console.error(err);
      setAvatarError(err instanceof Error ? err.message : 'Не удалось обновить аватар.');
    } finally {
      setAvatarStatus('idle');
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
    }
  };

  const handleAvatarRemove = async () => {
    if (!user?.avatarUrl || isRemovingAvatar) {
      return;
    }
    const confirmed = window.confirm('Удалить текущее фото профиля?');
    if (!confirmed) {
      return;
    }
    setIsRemovingAvatar(true);
    setAvatarError(null);
    setAvatarSuccessMessage(null);
    try {
      await removeAvatar();
      setAvatarSuccessMessage('Фото профиля удалено.');
      window.setTimeout(() => setAvatarSuccessMessage(null), 2500);
    } catch (err) {
      console.error(err);
      setAvatarError(err instanceof Error ? err.message : 'Не удалось удалить аватар.');
    } finally {
      setIsRemovingAvatar(false);
    }
  };

  return (
    <AccountSection
      title="Профиль"
      description="Обновляйте личные данные и контакты, чтобы поддержка и партнёры быстрее вас находили."
    >
      <div className="flex flex-col gap-6 rounded-2xl border border-gray-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-2xl font-semibold text-blue-700">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt="Аватар"
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              (user?.name?.[0] ?? user?.email?.[0] ?? 'A').toUpperCase()
            )}
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">Аватар профиля</p>
            <p className="text-xs text-gray-500">JPEG, PNG или WebP до 5 МБ.</p>
            {avatarError && (
              <p className="mt-1 text-xs text-red-600">{avatarError}</p>
            )}
            {avatarSuccessMessage && !avatarError && (
              <p className="mt-1 text-xs text-green-600">{avatarSuccessMessage}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={avatarStatus === 'uploading'}
          >
            {avatarStatus === 'uploading' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Загружаем…
              </>
            ) : (
              'Обновить фото'
            )}
          </button>
          {user?.avatarUrl && (
            <>
              <button
                type="button"
                onClick={() => void handleAvatarRemove()}
                className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isRemovingAvatar}
              >
                {isRemovingAvatar ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Удаляем…
                  </>
                ) : (
                  'Удалить фото'
                )}
              </button>
              <a
                href={user.avatarUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Открыть оригинал
              </a>
            </>
          )}
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) {
                void handleAvatarChange(file);
              }
            }}
          />
        </div>
      </div>

      <form className="space-y-6" onSubmit={handleSubmit} noValidate>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-gray-700" htmlFor="profile-name">
              Имя или псевдоним
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={event => setName(event.target.value)}
              className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Иван Иванов"
              autoComplete="name"
            />
          </div>
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-gray-700" htmlFor="profile-email">
              Электронная почта
            </label>
            <input
              id="profile-email"
              type="email"
              value={user?.email ?? ''}
              readOnly
              className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600 focus:outline-none"
              aria-describedby="profile-email-hint"
            />
            <p id="profile-email-hint" className="text-xs text-gray-500">
              Email меняется через поддержку — он используется только для входа и связи с сервисом.
            </p>
          </div>
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-gray-700" htmlFor="profile-phone">
              Телефон (опционально)
            </label>
            <input
              id="profile-phone"
              type="tel"
              value={phone}
              onChange={event => setPhone(event.target.value)}
              className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="+7 (___) ___-__-__"
              autoComplete="tel"
            />
          </div>
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-gray-700" htmlFor="profile-company">
              Компания (опционально)
            </label>
            <input
              id="profile-company"
              type="text"
              value={company}
              onChange={event => setCompany(event.target.value)}
              className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Astrum LLC"
              autoComplete="organization"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {status === 'success' && !error && (
          <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            Профиль обновлён.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-full bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={status === 'saving'}
          >
            {status === 'saving' ? 'Сохраняем…' : 'Сохранить изменения'}
          </button>
          <p className="text-xs text-gray-500">
            Последнее обновление: {user ? new Date(user.updatedAt).toLocaleString() : '—'}
          </p>
        </div>
      </form>
    </AccountSection>
  );
}
