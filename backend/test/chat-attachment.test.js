const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_MAX_IMAGE_BYTES,
  detectImageMime,
  getImageExtension,
  getMaxImageBytes,
  sanitizeOriginalFilename,
} = require('../src/services/chatAttachment.service');

test('private chat image validation recognizes supported file signatures', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const webp = Buffer.from('RIFF0000WEBP', 'ascii');

  assert.equal(detectImageMime(jpeg), 'image/jpeg');
  assert.equal(detectImageMime(png), 'image/png');
  assert.equal(detectImageMime(webp), 'image/webp');
  assert.equal(detectImageMime(Buffer.from('<script>alert(1)</script>')), null);
  assert.equal(getImageExtension('image/jpeg'), '.jpg');
  assert.equal(getImageExtension('image/svg+xml'), null);
});

test('chat attachment filenames are safe and size limit is configurable', () => {
  const previousLimit = process.env.CHAT_IMAGE_MAX_BYTES;
  try {
    delete process.env.CHAT_IMAGE_MAX_BYTES;
    assert.equal(getMaxImageBytes(), DEFAULT_MAX_IMAGE_BYTES);
    process.env.CHAT_IMAGE_MAX_BYTES = '1048576';
    assert.equal(getMaxImageBytes(), 1048576);
    process.env.CHAT_IMAGE_MAX_BYTES = 'not-a-size';
    assert.throws(getMaxImageBytes, /CHAT_IMAGE_MAX_BYTES/);
  } finally {
    if (previousLimit === undefined) delete process.env.CHAT_IMAGE_MAX_BYTES;
    else process.env.CHAT_IMAGE_MAX_BYTES = previousLimit;
  }
  assert.equal(sanitizeOriginalFilename('C:\\fakepath\\../../ crop.png'), 'crop.png');
  assert.equal(sanitizeOriginalFilename(''), 'image');
});
