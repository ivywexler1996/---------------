import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { Request } from 'express';
import { exchangeRequestRepository, activityRepository } from '../db';
import { verifyAccessToken } from '../services/tokenService';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { notifySupport } from '../services/telegramService';
import { findRuntimeAsset } from '../services/assetService';
import { fetchSimplePrices } from '../services/priceService';

const router = Router();

const limiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false
});

const telegramRegex = /^@?[A-Za-z0-9_]{5,}$/u;
const normalizeTelegramHandle = (value: string) => (value.startsWith('@') ? value : `@${value}`);

const quoteRequestSchema = z
  .object({
    from_token: z.string().trim().min(1),
    from_network: z.string().trim().min(1).optional().nullable(),
    to_token: z.string().trim().min(1),
    to_network: z.string().trim().min(1).optional().nullable(),
    from_amount: z.coerce.number().gt(0, 'Сумма обмена должна быть больше 0.')
  })
  .strict();

const createRequestSchema = z
  .object({
    from_token: z.string().trim().min(1),
    from_network: z.string().trim().min(1).optional().nullable(),
    from_amount: z.coerce.number().gt(0, 'Сумма обмена должна быть больше 0.'),
    to_token: z.string().trim().min(1),
    to_network: z.string().trim().min(1).optional().nullable(),
    to_amount: z.coerce.number().gt(0, 'Сумма к получению должна быть больше 0.'),
    full_name: z.string().trim().min(1),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().max(64).optional().nullable(),
    telegram: z
      .string()
      .trim()
      .optional()
      .nullable()
      .refine(value => !value || telegramRegex.test(value), {
        message: 'Укажите корректный Telegram.'
      }),
    wallet_address: z.string().trim().min(1),
    comments: z.string().trim().optional().nullable(),
    payment_address: z.string().trim().min(1),
    rate: z.coerce.number().positive(),
    service_fee: z.coerce.number().min(0),
    network_fee: z.coerce.number().min(0),
    quote_expires_at: z.string().datetime()
  })
  .strict();

const QUOTE_TTL_MS = 60_000;
const QUOTE_GRACE_MS = 5_000;
const RATE_TOLERANCE = 1e-6;
const MANUAL_REVIEW_THRESHOLD_USD = 5000;

const getTolerance = (decimals: number) => 1 / Math.pow(10, Math.min(decimals, 6));
const roundTo = (value: number, decimals: number) => Number(value.toFixed(Math.min(decimals, 8)));

type ResolvedAsset = NonNullable<ReturnType<typeof findRuntimeAsset>>;

const computeQuote = async (
  fromAsset: ResolvedAsset,
  toAsset: ResolvedAsset,
  fromAmount: number
) => {
  const priceResponse = await fetchSimplePrices([fromAsset.coingeckoId, toAsset.coingeckoId], ['usd']);
  const fromPriceUsd = priceResponse[fromAsset.coingeckoId]?.usd;
  const toPriceUsd = priceResponse[toAsset.coingeckoId]?.usd;

  if (typeof fromPriceUsd !== 'number' || fromPriceUsd <= 0 || typeof toPriceUsd !== 'number' || toPriceUsd <= 0) {
    throw new Error('Не удалось получить актуальные курсы. Попробуйте позже.');
  }

  const fromValueUsd = fromAmount * fromPriceUsd;
  const baseReceiveAmount = fromValueUsd / toPriceUsd;
  const serviceFeeAmount = baseReceiveAmount * (toAsset.serviceFeeBps / 10_000);
  const networkFeeAmount = toAsset.networkFee ?? 0;
  const expectedTotalReceive = Math.max(baseReceiveAmount - serviceFeeAmount - networkFeeAmount, 0);
  const expectedRate = fromPriceUsd / toPriceUsd;

  const normalizedToAmount = roundTo(expectedTotalReceive, toAsset.decimals);
  const normalizedServiceFee = roundTo(serviceFeeAmount, toAsset.decimals);
  const normalizedNetworkFee = roundTo(networkFeeAmount, toAsset.decimals);
  const normalizedRate = Number(expectedRate.toFixed(8));

  return {
    fromPriceUsd,
    toPriceUsd,
    fromValueUsd,
    serviceFeeAmount,
    networkFeeAmount,
    expectedTotalReceive,
    expectedRate,
    normalizedToAmount,
    normalizedServiceFee,
    normalizedNetworkFee,
    normalizedRate
  };
};

const getOptionalUserId = (req: Request): string | null => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (!token) {
      return null;
    }
    const user = verifyAccessToken(token);
    return user?.id ?? null;
  }
  return null;
};

router.post('/quote', limiter, async (req, res, next) => {
  try {
    const payload = quoteRequestSchema.parse(req.body);
    const fromAsset = findRuntimeAsset(payload.from_token, payload.from_network);
    if (!fromAsset) {
      return res.status(400).json({ message: 'Неподдерживаемый токен для отправки.' });
    }
    const toAsset = findRuntimeAsset(payload.to_token, payload.to_network);
    if (!toAsset) {
      return res.status(400).json({ message: 'Неподдерживаемый токен для получения.' });
    }
    if (payload.from_amount < fromAsset.minAmount) {
      return res.status(400).json({
        message: `Минимальная сумма для ${fromAsset.symbol} (${fromAsset.networkLabel}) — ${fromAsset.minAmount}.`
      });
    }

    let quote;
    try {
      quote = await computeQuote(fromAsset, toAsset, payload.from_amount);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось получить актуальные курсы. Попробуйте позже.';
      return res.status(502).json({ message });
    }

    const expiresAt = new Date(Date.now() + QUOTE_TTL_MS);

    return res.json({
      quote: {
        rate: quote.normalizedRate.toString(),
        serviceFee: quote.normalizedServiceFee.toString(),
        networkFee: quote.normalizedNetworkFee.toString(),
        totalReceive: quote.normalizedToAmount.toString(),
        expiresAt: expiresAt.toISOString(),
        ttlMs: QUOTE_TTL_MS
      }
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Некорректные параметры котировки', issues: error.issues });
    }
    return next(error);
  }
});

router.post('/', limiter, async (req, res, next) => {
  try {
    const data = createRequestSchema.parse(req.body);
    const phone = (data.phone ?? '').trim();
    if (phone && phone.length < 3) {
      return res.status(400).json({ message: 'Укажите корректный номер телефона.' });
    }
    const telegramHandle = data.telegram?.trim() ?? '';
    const normalizedTelegram = telegramHandle ? normalizeTelegramHandle(telegramHandle) : '';
    if (!phone && !normalizedTelegram) {
      return res.status(400).json({ message: 'Укажите телефон или Telegram для связи.' });
    }

    const fromAsset = findRuntimeAsset(data.from_token, data.from_network);
    if (!fromAsset) {
      return res.status(400).json({ message: 'Неподдерживаемый токен для отправки.' });
    }

    const toAsset = findRuntimeAsset(data.to_token, data.to_network);
    if (!toAsset) {
      return res.status(400).json({ message: 'Неподдерживаемый токен для получения.' });
    }

    const fromAmount = data.from_amount;
    const toAmount = data.to_amount;

    if (!Number.isFinite(fromAmount) || fromAmount <= 0) {
      return res.status(400).json({ message: 'Сумма обмена указана некорректно.' });
    }

    if (fromAmount < fromAsset.minAmount) {
      return res.status(400).json({
        message: `Минимальная сумма для ${fromAsset.symbol} (${fromAsset.networkLabel}) — ${fromAsset.minAmount}.`
      });
    }

    if (!Number.isFinite(toAmount) || toAmount <= 0) {
      return res.status(400).json({ message: 'Сумма к получению указана некорректно.' });
    }

    const expiresAtMs = Date.parse(data.quote_expires_at);
    if (Number.isNaN(expiresAtMs)) {
      return res.status(400).json({ message: 'Некорректная метка времени котировки.' });
    }

    const now = Date.now();
    if (expiresAtMs < now) {
      return res.status(400).json({ message: 'Котировка истекла, обновите расчёт.' });
    }

    if (expiresAtMs - now > QUOTE_TTL_MS + QUOTE_GRACE_MS) {
      return res.status(400).json({ message: 'Некорректное время действия котировки.' });
    }

    if (data.payment_address.toLowerCase() !== fromAsset.depositAddress.toLowerCase()) {
      return res.status(400).json({ message: 'Неверный адрес приёма средств. Используйте адрес из формы.' });
    }

    const tolerance = getTolerance(toAsset.decimals);

    let quote;
    try {
      quote = await computeQuote(fromAsset, toAsset, fromAmount);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось получить актуальные курсы. Попробуйте позже.';
      return res.status(502).json({ message });
    }

    if (Math.abs(data.service_fee - quote.serviceFeeAmount) > tolerance) {
      return res.status(400).json({ message: 'Котировка устарела — расчитайте стоимость заново.' });
    }

    if (Math.abs(data.network_fee - quote.networkFeeAmount) > tolerance) {
      return res.status(400).json({ message: 'Котировка устарела — расчитайте стоимость заново.' });
    }

    if (Math.abs(toAmount - quote.expectedTotalReceive) > tolerance) {
      return res.status(400).json({ message: 'Котировка устарела — расчитайте стоимость заново.' });
    }

    if (Math.abs(data.rate - quote.expectedRate) > RATE_TOLERANCE) {
      return res.status(400).json({ message: 'Котировка устарела — расчитайте стоимость заново.' });
    }

    const userId = getOptionalUserId(req);
    const record = exchangeRequestRepository.create({
      from_token: fromAsset.symbol,
      from_network: fromAsset.networkLabel,
      from_amount: fromAmount,
      to_token: toAsset.symbol,
      to_network: toAsset.networkLabel,
      to_amount: quote.normalizedToAmount,
      full_name: data.full_name,
      email: data.email,
      phone,
      telegram: normalizedTelegram || null,
      wallet_address: data.wallet_address,
      comments: data.comments && data.comments.length > 0 ? data.comments : null,
      payment_address: fromAsset.depositAddress,
      rate: quote.normalizedRate,
      service_fee: quote.normalizedServiceFee,
      network_fee: quote.normalizedNetworkFee,
      quote_expires_at: new Date(expiresAtMs).toISOString(),
      status: 'pending',
      userId
    });

    if (record.userId) {
      activityRepository.add({
        userId: record.userId,
        kind: 'request',
        action: 'exchange_request_created',
        metadata: {
          requestId: record.id,
          from: record.from_token,
          to: record.to_token,
          amount: record.from_amount,
          usdValue: quote.fromValueUsd
        },
        ipAddress: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null
      });
    }

    res.status(201).json({ id: record.id, createdAt: record.createdAt, status: record.status });

    const requiresReview = quote.fromValueUsd >= MANUAL_REVIEW_THRESHOLD_USD;

    void notifySupport.exchangeRequest({
      id: record.id,
      fromToken: `${fromAsset.symbol} (${fromAsset.networkLabel})`,
      fromAmount,
      toToken: `${toAsset.symbol} (${toAsset.networkLabel})`,
      toAmount: quote.normalizedToAmount,
      email: record.email,
      phone: record.phone,
      telegram: record.telegram,
      usdValue: quote.fromValueUsd,
      requiresReview
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Некорректные данные заявки', issues: error.issues });
    }
    return next(error);
  }
});

router.get('/mine', authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const requests = exchangeRequestRepository.listByUserId(authReq.user.id);
  return res.json({ requests });
});

export const exchangeRouter = router;
