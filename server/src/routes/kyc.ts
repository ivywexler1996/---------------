import { Router } from 'express';
import type { Request, Express } from 'express';
import multer, { type FileFilterCallback } from 'multer';
import { z } from 'zod';
import { activityRepository, documentRepository, verificationRepository } from '../db';
import type { DocumentRecord } from '../types';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { generateKycObjectKey, getObjectUrl, storage } from '../storage';
import { notifySupport } from '../services/telegramService';

const router = Router();

const allowedMimeTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png'
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
    files: 5
  },
  fileFilter: (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    if (allowedMimeTypes.has(file.mimetype)) {
      cb(null, true);
    } else {
      (req as any).fileValidationError = 'Поддерживаются только PDF, JPEG или PNG.';
      cb(null, false);
    }
  }
});

const withSignedUrl = async (document: DocumentRecord) => {
  const url = await getObjectUrl(document.storageKey);
  return {
    ...document,
    url
  };
};

router.get('/status', authenticate, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const verification = verificationRepository.getByUserId(authReq.user.id);
  const documentsRaw = documentRepository.listByUserId(authReq.user.id);
  const documents = await Promise.all(documentsRaw.map(withSignedUrl));

  return res.json({
    status: verification.status,
    updatedAt: verification.updatedAt,
    note: verification.note ?? null,
    documents
  });
});

router.post(
  '/documents',
  authenticate,
  upload.array('files', 5),
  async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    if ((req as any).fileValidationError) {
      return res.status(400).json({ message: (req as any).fileValidationError });
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (!files.length) {
      return res.status(400).json({ message: 'Не выбраны файлы для загрузки.' });
    }

    for (const file of files) {
      const key = generateKycObjectKey(authReq.user.id, file.originalname);
      await storage.upload({
        key,
        contentType: file.mimetype,
        body: file.buffer,
        visibility: 'private'
      });

      documentRepository.create({
        userId: authReq.user.id,
        storageKey: key,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size
      });
    }

    verificationRepository.setStatus(authReq.user.id, 'pending');

    activityRepository.add({
      userId: authReq.user.id,
      kind: 'kyc',
      action: 'documents_uploaded',
      metadata: { count: files.length },
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null
    });

    const documentsRaw = documentRepository.listByUserId(authReq.user.id);
    const documents = await Promise.all(documentsRaw.map(withSignedUrl));

    void notifySupport.kycUploaded({
      userEmail: authReq.user.email,
      files: files.map(file => ({ name: file.originalname, size: file.size }))
    });

    return res.status(201).json({ documents });
  }
);

router.delete('/documents/:id', authenticate, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const { id: documentId } = req.params as { id: string };
  const document = documentRepository.delete(authReq.user.id, documentId);
  if (!document) {
    return res.status(404).json({ message: 'Документ не найден.' });
  }

  await storage.delete(document.storageKey).catch(() => {
    // ignore deletion errors to avoid blocking user actions
  });

  const remaining = documentRepository.listByUserId(authReq.user.id);
  if (remaining.length === 0) {
    verificationRepository.setStatus(authReq.user.id, 'not_started');
  }

  activityRepository.add({
    userId: authReq.user.id,
    kind: 'kyc',
    action: 'document_deleted',
    metadata: { documentId: document.id },
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null
  });

  const documents = await Promise.all(remaining.map(withSignedUrl));

  return res.json({ documents });
});

const submitSchema = z.object({
  status: z.enum(['pending', 'not_started']).optional()
});

router.post('/status', authenticate, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Некорректный статус', issues: parsed.error.issues });
  }

  const status = parsed.data.status ?? 'pending';
  const updated = verificationRepository.setStatus(authReq.user.id, status);

  activityRepository.add({
    userId: authReq.user.id,
    kind: 'kyc',
    action: 'verification_status_updated',
    metadata: { status },
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null
  });

  const documentsRaw = documentRepository.listByUserId(authReq.user.id);
  const documents = await Promise.all(documentsRaw.map(withSignedUrl));

  return res.json({
    status: updated.status,
    updatedAt: updated.updatedAt,
    note: updated.note ?? null,
    documents
  });
});

export const kycRouter = router;
