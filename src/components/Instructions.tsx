import { Info } from 'lucide-react';

export function Instructions() {
  return (
    <div className="bg-white rounded-2xl shadow-lg p-6 w-full h-full flex flex-col">
      <div className="flex items-center gap-2 mb-4">
        <Info className="w-6 h-6 text-blue-600" />
        <h3 className="text-xl font-bold text-gray-900">
          Пошаговая инструкция обмена
        </h3>
      </div>
      <ol className="space-y-3 text-gray-700 flex-1">
        <li className="flex gap-3">
          <span className="font-bold text-blue-600 flex-shrink-0">1.</span>
          <span>Выберите валюту, кликнув на её иконку.</span>
        </li>
        <li className="flex gap-3">
          <span className="font-bold text-blue-600 flex-shrink-0">2.</span>
          <span>Введите количество в поле «Вы платите».</span>
        </li>
        <li className="flex gap-3">
          <span className="font-bold text-blue-600 flex-shrink-0">3.</span>
          <span>При необходимости нажмите кнопку переключения для смены валют местами.</span>
        </li>
        <li className="flex gap-3">
          <span className="font-bold text-blue-600 flex-shrink-0">4.</span>
          <span>Нажмите «Обменять сейчас» и заполните форму.</span>
        </li>
        <li className="flex gap-3">
          <span className="font-bold text-blue-600 flex-shrink-0">5.</span>
          <span>Укажите ФИО, e-mail, телефон, адрес кошелька и комментарии.</span>
        </li>
        <li className="flex gap-3">
          <span className="font-bold text-blue-600 flex-shrink-0">6.</span>
          <span>
            Нажмите «Отправить» — увидите подтверждение и адрес для оплаты.
          </span>
        </li>
      </ol>
    </div>
  );
}
