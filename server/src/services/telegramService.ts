import { env } from '../env';

const TELEGRAM_API_BASE = 'https://api.telegram.org';

const isTelegramConfigured = Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_SUPPORT_CHAT_ID);

const callTelegram = async (payload: { text: string; parseMode?: 'HTML' | 'Markdown' | 'MarkdownV2' }) => {
  if (!isTelegramConfigured) {
    return;
  }

  const url = `${TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_SUPPORT_CHAT_ID,
        text: payload.text,
        parse_mode: payload.parseMode ?? undefined
      })
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      throw new Error(`Telegram sendMessage failed: ${response.status} ${errorText}`);
    }
  } catch (error) {
    console.error('[telegram] sendMessage error', error);
  }
};

export const notifySupport = {
  exchangeRequest: async (options: {
    id: string;
    fromToken: string;
    fromAmount: number;
    toToken: string;
    toAmount: number;
    email: string;
    phone: string;
    telegram?: string | null;
    usdValue?: number;
    requiresReview?: boolean;
  }) => {
    const lines = [
      '🆕 Новая заявка на обмен',
      `ID: ${options.id}`,
      `Из: ${options.fromAmount} ${options.fromToken}`,
      `В: ${options.toAmount} ${options.toToken}`,
      `Email: ${options.email}`,
      `Телефон: ${options.phone || '—'}`
    ];
    if (options.telegram) {
      lines.push(`Telegram: ${options.telegram}`);
    }
    if (typeof options.usdValue === 'number') {
      const usdFormatted = options.usdValue.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD'
      });
      lines.splice(2, 0, `≈ ${usdFormatted}`);
    }
    if (options.requiresReview) {
      lines.push('⚠️ Требуется ручная проверка');
    }
    await callTelegram({ text: lines.join('\n') });
  },
  kycUploaded: async (options: { userEmail: string; files: Array<{ name: string; size: number }> }) => {
    const lines = [
      '📄 Пользователь загрузил KYC документы',
      `Email: ${options.userEmail}`,
      'Файлы:'
    ];
    options.files.forEach(file => {
      const sizeMb = (file.size / 1024 / 1024).toFixed(2);
      lines.push(` • ${file.name} (${sizeMb} МБ)`);
    });
    await callTelegram({ text: lines.join('\n') });
  },
  kycStatusChanged: async (options: { userEmail: string; status: string; note?: string | null }) => {
    const lines = [
      '📬 Изменён статус KYC',
      `Email: ${options.userEmail}`,
      `Статус: ${options.status}`
    ];
    if (options.note) {
      lines.push(`Комментарий: ${options.note}`);
    }
    await callTelegram({ text: lines.join('\n') });
  },
  requestStatusChanged: async (options: { requestId: string; status: string; updatedBy: string }) => {
    const lines = [
      '🔄 Обновлён статус заявки',
      `ID: ${options.requestId}`,
      `Статус: ${options.status}`,
      `Администратор: ${options.updatedBy}`
    ];
    await callTelegram({ text: lines.join('\n') });
  },
  contactForm: async (options: { name: string; telegram?: string; email?: string; message: string }) => {
    const lines = [
      '📨 Сообщение с формы контактов',
      `Имя: ${options.name || '—'}`
    ];
    if (options.telegram) {
      lines.push(`Telegram: ${options.telegram}`);
    }
    if (options.email) {
      lines.push(`Email: ${options.email}`);
    }
    lines.push('Сообщение:');
    lines.push(options.message);
    await callTelegram({ text: lines.join('\n') });
  }
};
