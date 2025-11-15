import type { NormalizedCoin } from '../../hooks/useMarkets';
import { TokenRow } from './TokenRow';

interface SectionProps {
  title: string;
  description: string;
  coins: NormalizedCoin[];
  accent: 'emerald' | 'rose' | 'purple' | 'blue';
  isLoading: boolean;
}

const accentBorder: Record<SectionProps['accent'], string> = {
  emerald: 'border-emerald-200',
  rose: 'border-rose-200',
  purple: 'border-purple-200',
  blue: 'border-blue-200',
};

export function Section({ title, description, coins, accent, isLoading }: SectionProps) {
  return (
    <section className="space-y-3">
      <header className="space-y-1">
        <h3 className="text-base font-semibold text-gray-900">{title}</h3>
        <p className="text-xs text-gray-500">{description}</p>
      </header>
      <div className="space-y-2">
        {isLoading
          ? Array.from({ length: 10 }).map((_, index) => (
              <div
                key={index}
                className={`h-14 animate-pulse rounded-xl border bg-white ${accentBorder[accent]} bg-gradient-to-r from-gray-100 via-gray-50 to-gray-100`}
              />
            ))
          : coins.map(coin => <TokenRow key={coin.id} coin={coin} />)}
      </div>
    </section>
  );
}
