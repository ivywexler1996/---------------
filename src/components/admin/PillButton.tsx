import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  children: ReactNode;
}

export function PillButton({ active = false, children, className = '', ...props }: PillButtonProps) {
  const baseClasses = [
    'inline-flex items-center justify-center rounded-full px-4 py-1.5 text-sm font-semibold',
    'transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
    'ring-1 ring-inset [-webkit-tap-highlight-color:transparent]'
  ];
  const stateClasses = active
    ? 'bg-blue-600 text-white ring-blue-600'
    : 'bg-white text-gray-700 ring-gray-200 hover:text-blue-700 hover:ring-blue-200';

  return (
    <button
      type="button"
      className={`${baseClasses.join(' ')} ${stateClasses} disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
