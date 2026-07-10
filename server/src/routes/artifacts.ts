import crypto from 'crypto';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { config, paths } from '../config';
import type { Artifact } from '../types';

/**
 * Artifact routes.
 *
 * Uploaded files (screenshots, logs, demo recordings, ...) are stored on disk
 * under $DATA_DIR/artifacts and served statically at /files/<name>. The upload
 * endpoint returns a fully-formed Artifact descriptor which the client then
 * attaches to an entry when it posts a box. This keeps artifacts as plain files
 * on disk that the user can browse directly.
 */
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, paths.artifacts()),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).slice(0, 12);
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadBytes },
});

export const artifactsRouter = Router();

// Upload one or more files. Field name: "files".
artifactsRouter.post('/', upload.array('files', 20), (req, res) => {
  const files = (req.files as Express.Multer.File[]) ?? [];
  const artifacts: Artifact[] = files.map((f) => ({
    id: crypto.randomUUID(),
    type: f.mimetype.startsWith('image/') ? 'image' : 'file',
    name: f.originalname,
    url: `/files/${f.filename}`,
    mime: f.mimetype,
    size: f.size,
    createdAt: new Date().toISOString(),
  }));
  res.status(201).json({ artifacts });
});
