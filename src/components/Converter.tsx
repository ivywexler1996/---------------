import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Big from 'big.js';
import { ArrowDownUp, Info } from 'lucide-react';
import { TokenSelector } from './TokenSelector';
import { SUPPORTED_ASSETS } from '../data/assets';
import { exchangeApi, pricesApi } from '../lib/api';
import { useAssets } from '../contexts/AssetsContext';
import type {
  AssetOption,
  AssetQuoteBreakdown,
  ConversionPayload,
  QuoteState,
} from '../types/token';

const PRICE_REFRESH_MS = 45_000;
const DEFAULT_QUOTE_TTL = 60_000;

const DEFAULT_FROM_ASSET_ID = 'btc-bitcoin';
const DEFAULT_TO_ASSET_ID = 'usdt-tron';

const sanitizeInput = (raw: string, decimals: number) => {
  let value = raw.replace(',', '.').replace(/[^\d.]/g, '');
  if (value === '') return '';

  const dotOccurrences = value.split('.').length - 1;
  if (dotOccurrences > 1) {
    const firstDot = value.indexOf('.');
    value = `${value.slice(0, firstDot + 1)}${value
      .slice(firstDot + 1)
      .replace(/\./g, '')}`;
  }

  if (value.startsWith('.')) {
    value = `0${value}`;
  }

  const [integerPart, fractionalPart = ''] = value.split('.');
  const normalizedInteger =
    integerPart === '0' ? '0' : integerPart.replace(/^0+(\d)/, '$1');
  const limitedFraction = fractionalPart.slice(0, decimals);

  if (limitedFraction.length > 0) {
    return `${normalizedInteger}.${limitedFraction}`;
  }

  if (value.endsWith('.')) {
    return `${normalizedInteger}.`;
  }

  return normalizedInteger;
};

interface ConverterProps {
  onExchange: (payload: ConversionPayload) => void;
  onExpandChange?: (expanded: boolean) => void;
}

export function Converter({ onExchange, onExpandChange }: ConverterProps) {
  const { assets: runtimeAssets } = useAssets();
  const [fromAssetId, setFromAssetId] = useState<string>(DEFAULT_FROM_ASSET_ID);
  const [toAssetId, setToAssetId] = useState<string>(DEFAULT_TO_ASSET_ID);
  const [isSelectorOpen, setSelectorOpen] = useState(false);
  const [selectorField, setSelectorField] = useState<'from' | 'to' | null>(null);

  const availableAssets = useMemo(
    () => runtimeAssets.filter(asset => asset.active !== false),
    [runtimeAssets]
  );

  const assetPool = useMemo(
    () => (availableAssets.length > 0 ? availableAssets : SUPPORTED_ASSETS),
    [availableAssets]
  );

  useEffect(() => {
    if (availableAssets.length === 0) return;
    const hasFrom = availableAssets.some(asset => asset.id === fromAssetId);
    const effectiveFromId = hasFrom ? fromAssetId : availableAssets[0].id;
    if (!hasFrom) {
      setFromAssetId(effectiveFromId);
    }
    if (!availableAssets.some(asset => asset.id === toAssetId)) {
      const fallback = availableAssets.find(asset => asset.id !== effectiveFromId) ?? availableAssets[0];
      setToAssetId(fallback.id);
    }
  }, [availableAssets, fromAssetId, toAssetId]);

  const fromAsset = useMemo(() => {
    const candidate =
      assetPool.find(asset => asset.id === fromAssetId) ?? assetPool[0];
    if (!candidate) {
      throw new Error('Нет доступных активов для обмена.');
    }
    return candidate;
  }, [assetPool, fromAssetId]);

  const toAsset = useMemo(() => {
    const candidate =
      assetPool.find(asset => asset.id === toAssetId) ??
      assetPool.find(asset => asset.id !== fromAsset.id) ??
      assetPool[0];
    if (!candidate) {
      throw new Error('Нет доступных активов для обмена.');
    }
    return candidate;
  }, [assetPool, toAssetId, fromAsset.id]);

  const uniqueCoinGeckoIds = useMemo(
    () => Array.from(new Set(assetPool.map(asset => asset.coingeckoId))),
    [assetPool]
  );

  const [fromAmount, setFromAmount] = useState('');
  const [toAmount, setToAmount] = useState('');
  const [quoteBreakdown, setQuoteBreakdown] =
    useState<AssetQuoteBreakdown | null>(null);
  const [quoteState, setQuoteState] = useState<QuoteState>({
    ttlMs: DEFAULT_QUOTE_TTL,
    expiresAt: null,
    lastUpdatedAt: null,
  });
  const [remainingTtl, setRemainingTtl] = useState(0);

  const [priceMap, setPriceMap] = useState<Record<string, string>>({});
  const [isFetchingPrices, setIsFetchingPrices] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const quoteRequestIdRef = useRef(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fromIconScale = fromAsset.iconScale ?? 1;
  const toIconScale = toAsset.iconScale ?? 1;

  const isQuoteExpired =
    quoteState.expiresAt !== null && Date.now() > quoteState.expiresAt;
  const isSameAsset = fromAsset.id === toAsset.id;
  const hasPositivePayout =
    quoteBreakdown != null &&
    (() => {
      try {
        return new Big(quoteBreakdown.totalReceive || '0').gt(0);
      } catch {
        return false;
      }
    })();

  const canSubmit =
    Boolean(
      fromAmount &&
        toAmount &&
        quoteBreakdown &&
        !validationError &&
        !quoteError &&
        !isQuoteExpired &&
        !isSameAsset &&
        hasPositivePayout
    ) && !isFetchingPrices && !quoteLoading;

  const isQuoteSectionVisible = Boolean(
    quoteBreakdown && !validationError && !isQuoteExpired
  );

  useEffect(() => {
    onExpandChange?.(isQuoteSectionVisible);
  }, [isQuoteSectionVisible, onExpandChange]);

  const openSelector = (field: 'from' | 'to') => {
    setSelectorField(field);
    setSelectorOpen(true);
  };

  const closeSelector = () => {
    setSelectorOpen(false);
    setSelectorField(null);
  };

  const fetchPrices = useCallback(async () => {
    if (uniqueCoinGeckoIds.length === 0) return;

    setIsFetchingPrices(true);
    try {
      const data = await pricesApi.fetch<Record<string, { usd?: number }>>(uniqueCoinGeckoIds, ['usd']);

      const nextPriceMap: Record<string, string> = {};
      uniqueCoinGeckoIds.forEach(id => {
        const usd = data[id]?.usd;
        if (typeof usd === 'number' && usd > 0) {
          nextPriceMap[id] = usd.toString();
        }
      });

      if (Object.keys(nextPriceMap).length === 0) {
        throw new Error('Empty price map received');
      }

      setPriceMap(nextPriceMap);
    } catch (error) {
      console.error(error);
    } finally {
      setIsFetchingPrices(false);
    }
  }, [uniqueCoinGeckoIds]);

  useEffect(() => {
    fetchPrices();
    const interval = setInterval(fetchPrices, PRICE_REFRESH_MS);
    return () => clearInterval(interval);
  }, [fetchPrices]);

  useEffect(() => {
    if (!quoteState.expiresAt) {
      setRemainingTtl(0);
      return;
    }

    const updateRemaining = () => {
      const msLeft = quoteState.expiresAt! - Date.now();
      setRemainingTtl(Math.max(0, Math.ceil(msLeft / 1000)));
    };

    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);

    return () => clearInterval(timer);
  }, [quoteState.expiresAt]);

  useEffect(() => {
    if (!fromAmount) {
      setToAmount('');
      setQuoteBreakdown(null);
      setValidationError(null);
      setQuoteError(null);
      setQuoteLoading(false);
      setQuoteState(prev => ({ ...prev, expiresAt: null }));
      return;
    }

    try {
      const sanitized = fromAmount.endsWith('.')
        ? fromAmount.slice(0, -1)
        : fromAmount;

      if (sanitized && sanitized !== '.') {
        const amount = new Big(sanitized || '0');
        const min = new Big(fromAsset.minAmount);

        if (amount.lt(min)) {
          setValidationError(
            `Минимальная сумма для ${fromAsset.symbol} (${fromAsset.networkLabel}) — ${fromAsset.minAmount}`
          );
          setToAmount('');
          setQuoteBreakdown(null);
          setQuoteError(null);
          setQuoteLoading(false);
          setQuoteState(prev => ({ ...prev, expiresAt: null }));
          return;
        }
      }

      setValidationError(null);
    } catch {
      setValidationError('Некорректное значение суммы.');
      setToAmount('');
      setQuoteBreakdown(null);
      setQuoteError(null);
      setQuoteLoading(false);
      setQuoteState(prev => ({ ...prev, expiresAt: null }));
      return;
    }

    if (isSameAsset) {
      setQuoteBreakdown(null);
      setQuoteError(null);
      setQuoteLoading(false);
      setQuoteState(prev => ({ ...prev, expiresAt: null }));
      return;
    }

    const amountNumber = Number(fromAmount);
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      setQuoteBreakdown(null);
      setToAmount('');
      setQuoteError(null);
      setQuoteLoading(false);
      setQuoteState(prev => ({ ...prev, expiresAt: null }));
      return;
    }

    const requestId = ++quoteRequestIdRef.current;
    setQuoteLoading(true);
    setQuoteError(null);

    const timer = window.setTimeout(async () => {
      try {
        const response = await exchangeApi.quote({
          from_token: fromAsset.symbol,
          from_network: fromAsset.networkLabel,
          to_token: toAsset.symbol,
          to_network: toAsset.networkLabel,
          from_amount: amountNumber,
        });
        if (quoteRequestIdRef.current !== requestId) return;
        const { quote } = response;
        setQuoteBreakdown({
          rate: quote.rate,
          serviceFee: quote.serviceFee,
          networkFee: quote.networkFee,
          totalReceive: quote.totalReceive,
        });
        setToAmount(quote.totalReceive);
        const expiresAt = new Date(quote.expiresAt).getTime();
        setQuoteState({
          ttlMs: quote.ttlMs,
          lastUpdatedAt: Date.now(),
          expiresAt,
        });
      } catch (error) {
        if (quoteRequestIdRef.current !== requestId) return;
        setQuoteBreakdown(null);
        setToAmount('');
        const message = error instanceof Error ? error.message : 'Не удалось получить котировку.';
        setQuoteError(message);
        setQuoteState(prev => ({ ...prev, expiresAt: null }));
      } finally {
        if (quoteRequestIdRef.current === requestId) {
          setQuoteLoading(false);
        }
      }
    }, 400);

    return () => {
      window.clearTimeout(timer);
    };
  }, [fromAmount, fromAsset, toAsset, isSameAsset]);

  const handleAmountChange = (raw: string) => {
    const sanitized = sanitizeInput(raw, fromAsset.decimals);
    setFromAmount(sanitized);
  };

  const handleAssetSelect = (asset: AssetOption) => {
    if (selectorField === 'from') {
      setFromAssetId(asset.id);
      setFromAmount('');
      setToAmount('');
      setQuoteBreakdown(null);
      setQuoteError(null);
      setQuoteLoading(false);
      setQuoteState(prev => ({
        ...prev,
        expiresAt: null,
        lastUpdatedAt: null,
      }));
    } else if (selectorField === 'to') {
      setToAssetId(asset.id);
      setQuoteBreakdown(null);
      setQuoteError(null);
      setQuoteLoading(false);
      setQuoteState(prev => ({
        ...prev,
        expiresAt: null,
        lastUpdatedAt: null,
      }));
    }
    closeSelector();
  };

  const handleSwitch = () => {
    setFromAssetId(toAsset.id);
    setToAssetId(fromAsset.id);
    setFromAmount('');
    setToAmount('');
    setQuoteBreakdown(null);
    setValidationError(null);
    setQuoteError(null);
    setQuoteLoading(false);
    setQuoteState(prev => ({
      ...prev,
      expiresAt: null,
      lastUpdatedAt: null,
    }));
  };

  const handleSubmit = () => {
    if (!quoteBreakdown || !canSubmit) return;

    onExchange({
      from: fromAsset,
      to: toAsset,
      fromAmount,
      toAmount,
      quote: quoteBreakdown,
      quoteExpiresAt: quoteState.expiresAt,
    });
  };

  const priceInfo = useMemo(() => {
    const fromPrice = priceMap[fromAsset.coingeckoId];
    const toPrice = priceMap[toAsset.coingeckoId];
    return {
      fromPrice: fromPrice ? Number(fromPrice) : null,
      toPrice: toPrice ? Number(toPrice) : null,
    };
  }, [fromAsset.coingeckoId, priceMap, toAsset.coingeckoId]);

  return (
    <>
      <div className="bg-white rounded-2xl shadow-lg p-6 w-full space-y-5">
        <div>
          <label className="text-sm font-bold text-gray-700 mb-2 block">
            Вы платите
          </label>
          <div className="flex items-center gap-3 p-4 border border-gray-200 rounded-2xl hover:border-gray-300 transition-colors bg-white">
            <button
              type="button"
              onClick={() => openSelector('from')}
              className="flex items-center gap-3 hover:opacity-80 transition-opacity shrink-0"
            >
              <div className="w-11 h-11 rounded-full ring-1 ring-gray-200 ring-offset-1 ring-offset-white bg-white overflow-hidden flex items-center justify-center">
                <img
                  src={fromAsset.image}
                  alt={fromAsset.name}
                  width={44}
                  height={44}
                  style={{ transform: `scale(${fromIconScale})` }}
                  className="max-w-[80%] max-h-[80%] object-contain"
                />
              </div>
              <div className="text-left">
                <div className="font-semibold text-gray-900 flex items-center gap-1.5">
                  {fromAsset.symbol}
                  <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full whitespace-nowrap leading-tight">
                    {fromAsset.networkLabel}
                  </span>
                </div>
                <p className="text-xs text-gray-500 truncate max-w-[140px]">
                  {fromAsset.name}
                </p>
              </div>
            </button>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={fromAmount}
              onChange={e => handleAmountChange(e.target.value)}
              className="ml-auto text-right text-xl font-semibold text-gray-900 bg-transparent outline-none flex-1 min-w-[120px] tabular-nums"
            />
          </div>
          {priceInfo.fromPrice && (
            <p className="text-sm text-gray-500 text-right mt-1">
              1 {fromAsset.symbol} ≈ ${priceInfo.fromPrice.toFixed(2)}
            </p>
          )}
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleSwitch}
            className="w-12 h-12 bg-gray-100 hover:bg-gray-200 rounded-full flex items-center justify-center transition-colors"
            aria-label="Поменять местами активы"
          >
            <ArrowDownUp className="w-5 h-5 text-gray-700" />
          </button>
        </div>

        <div>
          <label className="text-sm font-bold text-gray-700 mb-2 block">
            Вы получаете
          </label>
          <div className="flex items-center gap-3 p-4 border border-gray-200 rounded-2xl hover:border-gray-300 transition-colors bg-white">
            <button
              type="button"
              onClick={() => openSelector('to')}
              className="flex items-center gap-3 hover:opacity-80 transition-opacity"
            >
              <div className="w-11 h-11 rounded-full ring-1 ring-gray-200 ring-offset-1 ring-offset-white bg-white overflow-hidden flex items-center justify-center">
                <img
                  src={toAsset.image}
                  alt={toAsset.name}
                  width={44}
                  height={44}
                  style={{ transform: `scale(${toIconScale})` }}
                  className="max-w-[80%] max-h-[80%] object-contain"
                />
              </div>
              <div className="text-left">
                <div className="font-semibold text-gray-900 flex items-center gap-1.5">
                  {toAsset.symbol}
                  <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full whitespace-nowrap leading-tight">
                    {toAsset.networkLabel}
                  </span>
                </div>
                <p className="text-xs text-gray-500 truncate max-w-[140px]">
                  {toAsset.name}
                </p>
              </div>
            </button>
            <input
              type="text"
              value={toAmount}
              readOnly
              className="ml-auto text-right text-xl font-semibold text-gray-900 bg-transparent outline-none flex-1 min-w-[120px] tabular-nums cursor-not-allowed focus:outline-none"
            />
          </div>
          {priceInfo.toPrice && (
            <p className="text-sm text-gray-500 text-right mt-1">
              1 {toAsset.symbol} ≈ ${priceInfo.toPrice.toFixed(2)}
            </p>
          )}
        </div>

        {validationError && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            <Info className="w-4 h-4 flex-shrink-0 mt-1" />
            <p>{validationError}</p>
          </div>
        )}

        {isSameAsset && (
          <div className="flex items-start gap-2 rounded-xl bg-yellow-50 px-4 py-3 text-sm text-yellow-700">
            <Info className="w-4 h-4 flex-shrink-0 mt-1" />
            <p>Выберите разные активы для обмена.</p>
          </div>
        )}

        {quoteError && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            <Info className="w-4 h-4 flex-shrink-0 mt-1" />
            <p>{quoteError}</p>
          </div>
        )}

        {quoteBreakdown && !validationError && !isQuoteExpired && (
          <div className="rounded-2xl bg-gray-50 p-4 text-sm text-gray-700 space-y-2">
            <div className="flex justify-between">
              <span>Курс</span>
              <span>
                1 {fromAsset.symbol} = {quoteBreakdown.rate} {toAsset.symbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Комиссия сервиса</span>
              <span>
                {quoteBreakdown.serviceFee} {toAsset.symbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Комиссия сети</span>
              <span>
                {quoteBreakdown.networkFee} {toAsset.symbol}
              </span>
            </div>
            <div className="flex justify-between font-semibold text-gray-900">
              <span>К получению</span>
              <span>
                {quoteBreakdown.totalReceive} {toAsset.symbol}
              </span>
            </div>
            <div className="text-xs text-gray-500 flex justify-between pt-2 border-t border-gray-200">
              <span>Курс фиксирован</span>
              <span>
                {remainingTtl > 0
                  ? `Обновится через ${remainingTtl} сек`
                  : 'Курс истёк'}
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="w-full bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 text-white font-bold py-4 rounded-full transition-all shadow-md hover:shadow-lg disabled:from-gray-400 disabled:to-gray-400 disabled:cursor-not-allowed"
        >
          {quoteLoading ? 'Обновляем…' : isQuoteExpired ? 'Обновите курс' : 'Обменять сейчас'}
        </button>
      </div>

      <TokenSelector
        isOpen={isSelectorOpen}
        onClose={closeSelector}
        onSelect={handleAssetSelect}
        activeAssetId={
          selectorField === 'from'
            ? fromAsset.id
            : selectorField === 'to'
              ? toAsset.id
              : undefined
        }
        assets={assetPool}
      />
    </>
  );
}
