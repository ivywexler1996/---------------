import crypto from 'node:crypto';
import jwt, { type JwtPayload, type Secret, type SignOptions } from 'jsonwebtoken';
import { env, isProduction } from '../env';
import { refreshTokenRepository, toPublicUser, userRepository } from '../db';
import type { PublicUser, UserRecord } from '../types';

const parseDurationToMs = (value: string, label: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`Environment variable ${label} is empty.`);
  }

  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }

  const match = trimmed.match(/^(\d+)\s*([smhd])$/i);
  if (!match) {
    throw new Error(`Invalid duration format for ${label}: ${value}`);
  }
  const [, amountToken, unitToken] = match;
  if (!amountToken || !unitToken) {
    throw new Error(`Invalid duration format for ${label}: ${value}`);
  }

  const amount = Number(amountToken);
  const unit = unitToken.toLowerCase();

  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  const key = unit as keyof typeof multipliers;
  const multiplierMaybe = multipliers[key];
  if (multiplierMaybe === undefined) {
    throw new Error(`Unsupported duration unit in ${label}: ${unit}`);
  }

  const multiplier = multiplierMaybe;
  return amount * multiplier;
};

const accessExpiresInMs = parseDurationToMs(env.JWT_ACCESS_EXPIRES_IN, 'JWT_ACCESS_EXPIRES_IN');
const refreshExpiresInMs = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN, 'JWT_REFRESH_EXPIRES_IN');

const accessSecret: Secret = env.JWT_ACCESS_SECRET;
const accessExpiresInSeconds = Math.max(Math.floor(accessExpiresInMs / 1000), 1);

interface AccessTokenPayload extends JwtPayload {
  sub: string;
  email: string;
  role: UserRecord['role'];
}

const generateRefreshTokenValue = () => crypto.randomBytes(48).toString('base64url');

const signAccessToken = (user: UserRecord) => {
  const options: SignOptions = {
    expiresIn: accessExpiresInSeconds,
  };

  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    accessSecret,
    options,
  );
};

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  accessTokenExpiresAt: string;
  user: PublicUser;
}

export const issueTokenPair = (user: UserRecord, context: { userAgent?: string | null; ipAddress?: string | null }): TokenPair => {
  const accessToken = signAccessToken(user);
  const accessTokenExpiresAt = new Date(Date.now() + accessExpiresInMs).toISOString();

  const refreshTokenValue = generateRefreshTokenValue();
  const refreshExpiresAt = new Date(Date.now() + refreshExpiresInMs);
  refreshTokenRepository.create({
    token: refreshTokenValue,
    userId: user.id,
    expiresAt: refreshExpiresAt,
    userAgent: context.userAgent ?? null,
    ipAddress: context.ipAddress ?? null
  });

  return {
    accessToken,
    refreshToken: refreshTokenValue,
    refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
    accessTokenExpiresAt,
    user: toPublicUser(user)
  };
};

export const verifyAccessToken = (token: string): UserRecord | null => {
  try {
    const payload = jwt.verify(token, accessSecret) as AccessTokenPayload;
    const user = userRepository.findById(payload.sub);
    return user ?? null;
  } catch (error) {
    return null;
  }
};

export interface RefreshResult {
  user: PublicUser;
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

export const rotateRefreshToken = (token: string, context: { userAgent?: string | null; ipAddress?: string | null }): RefreshResult | null => {
  const record = refreshTokenRepository.findValidByToken(token);
  if (!record) {
    return null;
  }
  const user = userRepository.findById(record.userId);
  if (!user) {
    refreshTokenRepository.revokeById(record.id);
    return null;
  }
  if (user.status === 'banned') {
    refreshTokenRepository.revokeById(record.id);
    return null;
  }

  refreshTokenRepository.revokeById(record.id);
  const pair = issueTokenPair(user, context);

  return {
    user: pair.user,
    accessToken: pair.accessToken,
    accessTokenExpiresAt: pair.accessTokenExpiresAt,
    refreshToken: pair.refreshToken,
    refreshTokenExpiresAt: pair.refreshTokenExpiresAt
  };
};

export const logoutByRefreshToken = (token: string) => {
  const record = refreshTokenRepository.findValidByToken(token);
  if (!record) return;
  refreshTokenRepository.revokeById(record.id);
};

export const refreshCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? ('none' as const) : ('lax' as const),
  path: '/auth',
  maxAge: refreshExpiresInMs
};
