import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../services/tokenService';
import type { UserRecord } from '../types';

export interface AuthenticatedRequest extends Request {
  user: UserRecord;
}

export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Требуется авторизация.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: 'Требуется авторизация.' });
  }

  const user = verifyAccessToken(token);
  if (!user) {
    return res.status(401).json({ message: 'Недействительный или просроченный токен.' });
  }
  if (user.status === 'banned') {
    return res.status(403).json({ message: 'Аккаунт заблокирован.' });
  }

  (req as AuthenticatedRequest).user = user;
  return next();
};

export const authenticateAdmin = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Требуется авторизация.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: 'Требуется авторизация.' });
  }

  const user = verifyAccessToken(token);
  if (!user) {
    return res.status(401).json({ message: 'Недействительный или просроченный токен.' });
  }

  if (user.role !== 'admin') {
    return res.status(403).json({ message: 'Требуется роль администратора.' });
  }
  if (user.status === 'banned') {
    return res.status(403).json({ message: 'Аккаунт заблокирован.' });
  }

  (req as AuthenticatedRequest).user = user;
  return next();
};
