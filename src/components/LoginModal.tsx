import { FormEvent, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from './ui/Modal';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitch: () => void;
}

export function LoginModal({ isOpen, onClose, onSwitch }: LoginModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const validate = () => {
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Укажите корректный email.');
      return false;
    }
    if (!password.trim()) {
      setError('Введите пароль.');
      return false;
    }
    setError('');
    return true;
  };

  const resetState = () => {
    setError('');
    setEmail('');
    setPassword('');
  };

  const handleClose = useCallback(() => {
    resetState();
    onClose();
  }, [onClose]);

  const handleSwitch = () => {
    resetState();
    onSwitch();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) return;

    try {
      setIsSubmitting(true);
      setError('');

      const result = await login({ email: email.trim(), password });
      handleClose();

      let redirectPath: string | null = null;
      try {
        redirectPath = sessionStorage.getItem('auth:redirect');
        if (redirectPath) {
          sessionStorage.removeItem('auth:redirect');
          navigate(redirectPath, { replace: true });
          return;
        }
      } catch (storageError) {
        console.warn('[auth] Unable to read redirect path', storageError);
      }

      if (!redirectPath && result.user.role === 'admin') {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось войти. Попробуйте ещё раз.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      labelledBy="login-modal-title"
      className="bg-white rounded-2xl shadow-lg w-full max-w-md p-6"
    >
      <div className="flex items-center justify-between mb-6">
        <h2 id="login-modal-title" className="text-2xl font-bold text-gray-900">
          Войти
        </h2>
        <button
          type="button"
          onClick={handleClose}
          className="p-1 rounded-full hover:bg-gray-100 transition-colors"
          aria-label="Закрыть"
        >
          ✕
        </button>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1" htmlFor="login-email">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            className="w-full rounded-xl border border-gray-200 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="you@example.com"
            autoComplete="email"
            data-autofocus
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1" htmlFor="login-password">
            Пароль
          </label>
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            className="w-full rounded-xl border border-gray-200 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Введите пароль"
            autoComplete="current-password"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="w-full bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 text-white font-semibold py-3 rounded-full transition-all disabled:opacity-60 disabled:cursor-not-allowed"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Входим…' : 'Войти'}
        </button>
      </form>

      <p className="mt-4 text-sm text-gray-600 text-center">
        У вас нет аккаунта?{' '}
        <button
          type="button"
          onClick={handleSwitch}
          className="font-semibold text-blue-600 hover:text-blue-700"
        >
          Создать
        </button>
      </p>
    </Modal>
  );
}
