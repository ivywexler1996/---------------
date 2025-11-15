import { Archive, Shield, FileCheck, FileText } from 'lucide-react';
import { AccountSection } from './components/AccountSection';

export function PrivacyPage() {
  return (
    <AccountSection
      title="Приватность"
      description="Как мы храним данные, кто к ним имеет доступ и что вы можете сделать с информацией аккаунта."
    >
      <div className="space-y-6">
        <div className="rounded-2xl border border-gray-200 bg-gray-50/80 p-5 text-sm text-gray-600">
          Все правила обработки персональных данных, сроки хранения документов KYC и порядок взаимодействия с поддержкой описаны в{' '}
          <a
            href="/rules"
            className="font-semibold text-blue-600 hover:text-blue-700"
          >
            политике сервиса
          </a>
          . Ниже — краткое резюме ключевых практик.
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {[
            {
              icon: Shield,
              title: 'Доступ и шифрование',
              description:
                'Аккаунты защищены паролем и refresh-токенами, доступ ограничен авторизованным сотрудникам по принципу необходимости.',
            },
            {
              icon: FileCheck,
              title: 'Документы и KYC',
              description:
                'Файлы хранятся в локальном зашифрованном хранилище или S3 и могут быть удалены вами в разделе «Документы».',
            },
            {
              icon: Archive,
              title: 'Выгрузка данных',
              description:
                'В следующем релизе появится автоматическая выгрузка JSON с историей заявок и активностей. Пока запросите её через поддержку.',
            },
            {
              icon: FileText,
              title: 'Удаление аккаунта',
              description:
                'Для закрытия профиля и удаления информации напишите на support@astrumbit.com — заявка обрабатывается в течение 3 рабочих дней.',
            },
          ].map(card => (
            <div
              key={card.title}
              className="flex gap-4 rounded-2xl border border-gray-200 bg-white p-5"
            >
              <div className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <card.icon className="h-5 w-5" aria-hidden />
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">{card.title}</h3>
                <p className="mt-2 text-sm text-gray-600">{card.description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AccountSection>
  );
}
