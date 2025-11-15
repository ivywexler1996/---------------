import { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import type { AssetOption } from '../types/token';
import { Modal } from './ui/Modal';

interface TokenSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (asset: AssetOption) => void;
  activeAssetId?: string | null;
  assets: AssetOption[];
}

export function TokenSelector({
  isOpen,
  onClose,
  onSelect,
  activeAssetId,
  assets
}: TokenSelectorProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredAssets = useMemo(() => {
    if (!searchQuery) return assets;
    const query = searchQuery.toLowerCase().trim();

    return assets.filter(asset => {
      const searchable = [
        asset.symbol,
        asset.name,
        asset.networkLabel,
        asset.network,
      ]
        .join(' ')
        .toLowerCase();

      return searchable.includes(query);
    });
  }, [searchQuery]);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelect = (asset: AssetOption) => {
    onSelect(asset);
    setSearchQuery('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="token-selector-title"
      className="bg-white rounded-2xl max-h-[90vh] overflow-hidden w-full max-w-md flex flex-col shadow-2xl"
    >
        <div className="p-5 border-b border-gray-100">
          <div className="flex items-center justify-between mb-4">
            <h2 id="token-selector-title" className="text-xl font-bold text-gray-900">
              Выберите актив
            </h2>
            <button
              onClick={onClose}
              className="p-1 hover:bg-gray-100 rounded-full transition-colors"
              aria-label="Закрыть выбор актива"
            >
              <X className="w-6 h-6 text-gray-500" />
            </button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Поиск по символу, названию или сети..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              data-autofocus
            />
          </div>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-gray-100">
          {filteredAssets.length === 0 && (
            <p className="text-center text-gray-500 py-6">
              Ничего не найдено. Попробуйте другой запрос.
            </p>
          )}

          {filteredAssets.map(asset => (
            <button
              key={asset.id}
              onClick={() => handleSelect(asset)}
              className="flex w-full items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors text-left"
            >
              <div className="w-12 h-12 rounded-full ring-1 ring-gray-200 ring-offset-1 ring-offset-white bg-white overflow-hidden flex items-center justify-center">
                <img
                  src={asset.image}
                  alt={`${asset.name} logo`}
                  width={48}
                  height={48}
                  style={{ transform: `scale(${asset.iconScale ?? 1})` }}
                  className="max-w-[80%] max-h-[80%] object-contain"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-gray-900">
                    {asset.symbol}
                  </span>
                  <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full whitespace-nowrap leading-tight">
                    {asset.networkLabel}
                  </span>
                </div>
                <p className="text-sm text-gray-500 truncate">{asset.name}</p>
              </div>
              {activeAssetId === asset.id && (
                <Check className="w-5 h-5 text-green-500" />
              )}
            </button>
          ))}
        </div>
    </Modal>
  );
}
