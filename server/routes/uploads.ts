import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.ts';
import { isAllowedMime, MAX_UPLOAD_BYTES, uploadMediaBuffer } from '../services/cloudinary.ts';

export const uploadsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    if (!isAllowedMime(mime)) {
      return cb(new Error('Unsupported file type. Upload JPG, PNG, WebP, GIF, MP4, WebM, MP3, M4A, OGG, or WAV.'));
    }
    cb(null, true);
  },
});

uploadsRouter.post('/', requireAuth, (req, res) => {
  upload.single('file')(req, res, async (err: unknown) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      return res.status(400).json({ error: msg });
    }
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'Attach a file to upload.' });
    }
    try {
      const folder = String(req.query.folder || 'skillcircle').replace(/[^a-z0-9_-]/gi, '') || 'skillcircle';
      const result = await uploadMediaBuffer(file.buffer, file.mimetype, folder);
      res.status(201).json(result);
    } catch (uploadErr) {
      const msg = uploadErr instanceof Error ? uploadErr.message : 'Unable to save upload.';
      res.status(500).json({ error: msg });
    }
  });
});
