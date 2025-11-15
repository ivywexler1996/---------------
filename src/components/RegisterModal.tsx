import { FormEvent, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from './ui/Modal';

interface RegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitch: () => void;
}

export function RegisterModal({ isOpen, onClose, onSwitch }: RegisterModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const { register } = useAuth();

  const validate = () => {
    if (!name.trim()) {
      setError('Укажите имя.');
      return false;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Укажите корректный email.');
      return false;
    }
    if (password.length < 6) {
      setError('Пароль должен содержать минимум 6 символов.');
      return false;
    }
    if (password !== confirmPassword) {
      setError('Пароли не совпадают.');
      return false;
    }
    if (!agree) {
      setError('Подтвердите согласие с правилами сервиса.');
      return false;
    }
    setError('');
    return true;
  };

  const resetState = () => {
    setName('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setAgree(false);
    setError('');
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
      await register({
        email: email.trim(),
        password,
        name: name.trim(),
      });
      handleClose();
      try {
        const redirectPath = sessionStorage.getItem('auth:redirect');
        if (redirectPath) {
          sessionStorage.removeItem('auth:redirect');
          navigate(redirectPath, { replace: true });
        }
      } catch (storageError) {
        console.warn('[auth] Unable to read redirect path', storageError);
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Не удалось зарегистрироваться. Попробуйте ещё раз.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      labelledBy="register-modal-title"
      className="bg-white rounded-2xl shadow-lg w-full max-w-md p-6"
    >
      <div className="flex items-center justify-between mb-6">
        <h2 id="register-modal-title" className="text-2xl font-bold text-gray-900">
          Регистрация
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
          <label className="block text-sm font-semibold text-gray-700 mb-1" htmlFor="register-name">
            Имя
          </label>
          <input
            id="register-name"
            type="text"
            value={name}
            onChange={event => setName(event.target.value)}
            className="w-full rounded-xl border border-gray-200 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Как к вам обращаться"
            autoComplete="name"
            data-autofocus
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1" htmlFor="register-email">
            Email
          </label>
          <input
            id="register-email"
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            className="w-full rounded-xl border border-gray-200 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="you@example.com"
            autoComplete="email"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1" htmlFor="register-password">
            Пароль
          </label>
          <input
            id="register-password"
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            className="w-full rounded-xl border border-gray-200 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Не менее 6 символов"
            autoComplete="new-password"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1" htmlFor="register-confirm">
            Повторите пароль
          </label>
          <input
            id="register-confirm"
            type="password"
            value={confirmPassword}
            onChange={event => setConfirmPassword(event.target.value)}
            className="w-full rounded-xl border border-gray-200 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Повторите пароль"
            autoComplete="new-password"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={agree}
            onChange={event => setAgree(event.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          Я принимаю{' '}
          <a href="/rules" target="_blank" rel="noreferrer" className="text-blue-600 hover:text-blue-700">
            правила сервиса
          </a>
        </label>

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
          {isSubmitting ? 'Регистрируем…' : 'Зарегистрироваться'}
        </button>
      </form>

      <p className="mt-4 text-sm text-gray-600 text-center">
        Уже есть аккаунт?{' '}
        <button
          type="button"
          onClick={handleSwitch}
          className="font-semibold text-blue-600 hover:text-blue-700"
        >
          Войти
        </button>
      </p>
    </Modal>
  );
}
