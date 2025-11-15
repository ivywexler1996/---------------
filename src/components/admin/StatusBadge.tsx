interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

const STATUS_CONFIG: Record<string, { label: string; classes: string }> = {
  pending: {
    label: 'Ожидает',
    classes: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  approved: {
    label: 'Подтверждён',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  rejected: {
    label: 'Отклонён',
    classes: 'bg-red-50 text-red-700 border-red-200'
  },
  completed: {
    label: 'Завершена',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  cancelled: {
    label: 'Отменена',
    classes: 'bg-gray-100 text-gray-600 border-gray-200'
  },
  failed: {
    label: 'Ошибка',
    classes: 'bg-red-50 text-red-700 border-red-200'
  },
  not_started: {
    label: 'Не начато',
    classes: 'bg-slate-100 text-slate-600 border-slate-200'
  }
};

export function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const normalized = status.toLowerCase();
  const config = STATUS_CONFIG[normalized] ?? {
    label: status,
    classes: 'bg-gray-100 text-gray-700 border-gray-200'
  };

  const padding = size === 'md' ? 'px-4 py-1 text-sm' : 'px-3 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-semibold ${padding} ${config.classes}`}
    >
      {config.label}
    </span>
  );
}
