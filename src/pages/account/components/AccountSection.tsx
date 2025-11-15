import type { ReactNode } from 'react';

interface AccountSectionProps {
  title: string;
  description: string;
  children?: ReactNode;
  cta?: ReactNode;
}

export function AccountSection({ title, description, children, cta }: AccountSectionProps) {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h2 className="text-2xl font-bold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-600">{description}</p>
      </header>
      <div className="space-y-6">{children}</div>
      {cta}
    </div>
  );
}
