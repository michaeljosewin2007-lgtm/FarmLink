const path = require('path');

const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_CONFIGURED_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function getMaxImageBytes() {
  const configured = process.env.CHAT_IMAGE_MAX_BYTES;
  if (!configured) return DEFAULT_MAX_IMAGE_BYTES;
  const value = Number(configured);
  if (!Number.isInteger(value) || value < 1 || value > MAX_CONFIGURED_IMAGE_BYTES) {
    throw new Error(`CHAT_IMAGE_MAX_BYTES must be an integer between 1 and ${MAX_CONFIGURED_IMAGE_BYTES}.`);
  }
  return value;
}

function detectImageMime(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (
    buffer.length >= 8
    && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return 'image/png';
  if (
    buffer.length >= 12
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP'
  ) return 'image/webp';
  return null;
}

function getImageExtension(mimeType) {
  return IMAGE_TYPES[mimeType] || null;
}

function sanitizeOriginalFilename(filename) {
  const base = path.basename(String(filename || '').replace(/\\/g, '/'));
  const safe = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[^\p{L}\p{N} ._()-]/gu, '_')
    .trim()
    .slice(0, 180);
  return safe || 'image';
}

function getPrivateChatUploadDirectory() {
  return path.join(__dirname, '..', '..', 'private-uploads', 'chat');
}

module.exports = {
  DEFAULT_MAX_IMAGE_BYTES,
  detectImageMime,
  getImageExtension,
  getMaxImageBytes,
  getPrivateChatUploadDirectory,
  sanitizeOriginalFilename,
};
