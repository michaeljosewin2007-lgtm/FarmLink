const multer = require('multer');
const { getMaxImageBytes } = require('../services/chatAttachment.service');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: getMaxImageBytes(), files: 1 },
}).single('image');

function chatImageUpload(req, res, next) {
  upload(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: `Images must be ${(getMaxImageBytes() / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB or smaller.`,
          errorCode: 'IMAGE_TOO_LARGE',
        });
      }
      return res.status(400).json({ error: 'Select one image to attach.', errorCode: 'INVALID_IMAGE_UPLOAD' });
    }
    if (error) return next(error);
    return next();
  });
}

module.exports = chatImageUpload;
