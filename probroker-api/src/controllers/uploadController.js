const { testR2Connection, getR2Stats } = require('../services/r2Storage');
const { uploadToImageService } = require('./adsController');

// The upload service's own image list (probroker_backend uploadMiddleware), minus SVG.
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/tiff'];

// Generic image upload endpoint -- POST /api/v1/upload (used by the Post Property photo step).
// The file is forwarded from this server to PRObroker's upload service (api.probroker.in), which
// stores it on S3 and returns the link. Server-to-server, so that service's CORS list never applies.
exports.uploadImage = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  if (req.file.size > 10 * 1024 * 1024) return res.status(400).json({ error: 'File too large (max 10MB)' });
  if (!IMAGE_TYPES.includes(req.file.mimetype)) {
    return res.status(400).json({ error: 'Use a JPG, PNG or WebP photo' });
  }
  try {
    const url = await uploadToImageService(req.file.buffer, req.file.mimetype, req.file.originalname || 'photo.jpg');
    res.json({ success: true, url });
  } catch (e) {
    console.error('[upload] image upload failed:', e.message);
    res.status(502).json({ success: false, error: 'Upload failed, please try again' });
  }
};

exports.r2Status = async (req, res) => {
  const status = await testR2Connection();
  const stats = await getR2Stats();
  res.json({ ...status, ...stats });
};
