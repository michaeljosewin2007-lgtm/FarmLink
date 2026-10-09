const { randomUUID } = require('node:crypto');
const { detectImageMime, getImageExtension } = require('./chatAttachment.service');

const STORAGE_PROVIDER = 'supabase';

function getStorageConfig() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return {
    url: url.replace(/\/+$/, ''),
    serviceKey,
    publicBucket: process.env.SUPABASE_PUBLIC_BUCKET || 'farmlink-public',
    privateBucket: process.env.SUPABASE_PRIVATE_BUCKET || 'farmlink-private',
  };
}

function encodeObjectPath(value) {
  return value.split('/').map(encodeURIComponent).join('/');
}

async function storageRequest(action, bucket, key, options = {}) {
  const config = getStorageConfig();
  if (!config) {
    const error = new Error('Cloud object storage is not configured.');
    error.code = 'STORAGE_NOT_CONFIGURED';
    throw error;
  }

  const endpoint = `${config.url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeObjectPath(key)}`;
  let response;
  try {
    response = await fetch(endpoint, {
      method: action,
      headers: {
        apikey: config.serviceKey,
        Authorization: `Bearer ${config.serviceKey}`,
        ...(options.contentType ? { 'Content-Type': options.contentType } : {}),
        ...(options.upsert ? { 'x-upsert': 'true' } : {}),
      },
      ...(options.body ? { body: options.body } : {}),
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    console.error('[FarmLink storage] request failed', JSON.stringify({
      action,
      code: error.name === 'TimeoutError' ? 'TIMEOUT' : error.code || error.cause?.code || 'NETWORK_ERROR',
    }));
    const storageError = new Error('Cloud object storage request failed.');
    storageError.code = error.name === 'TimeoutError' ? 'STORAGE_TIMEOUT' : 'STORAGE_NETWORK_ERROR';
    throw storageError;
  }

  if (!response.ok) {
    console.error('[FarmLink storage] provider rejected request', JSON.stringify({
      action,
      status: response.status,
      bucket,
    }));
    const error = new Error('Cloud object storage rejected the request.');
    error.code = response.status === 404 ? 'STORAGE_OBJECT_NOT_FOUND' : 'STORAGE_PROVIDER_ERROR';
    error.status = response.status;
    throw error;
  }
  return { response, config };
}

async function storeImage(file, folder) {
  const config = getStorageConfig();
  const mimeType = file.buffer ? detectImageMime(file.buffer) : file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
  const extension = getImageExtension(mimeType);
  if (!extension || (file.mimetype && file.mimetype !== mimeType && !(file.mimetype === 'image/jpg' && mimeType === 'image/jpeg'))) {
    const error = new Error('The uploaded image content does not match a supported image type.');
    error.code = 'UNSUPPORTED_IMAGE_TYPE';
    throw error;
  }

  if (!config) {
    if (!file.filename) {
      const error = new Error('Local image storage requires a disk-uploaded file.');
      error.code = 'STORAGE_NOT_CONFIGURED';
      throw error;
    }
    return {
      url: `/uploads/${folder}/${file.filename}`,
      key: null,
      provider: 'local',
      mimeType,
      size: file.size,
    };
  }

  if (!file.buffer) {
    const error = new Error('Cloud image uploads require an in-memory file.');
    error.code = 'STORAGE_INVALID_UPLOAD';
    throw error;
  }
  const key = `${folder}/${randomUUID()}${extension}`;
  await storageRequest('POST', config.publicBucket, key, {
    body: file.buffer,
    contentType: mimeType,
  });
  return {
    url: `${config.url}/storage/v1/object/public/${encodeURIComponent(config.publicBucket)}/${encodeObjectPath(key)}`,
    key,
    provider: STORAGE_PROVIDER,
    mimeType,
    size: file.size,
  };
}

async function storePrivateImage(buffer, key, mimeType) {
  const config = getStorageConfig();
  if (!config) {
    const error = new Error('Cloud object storage is not configured.');
    error.code = 'STORAGE_NOT_CONFIGURED';
    throw error;
  }
  await storageRequest('POST', config.privateBucket, key, {
    body: buffer,
    contentType: mimeType,
  });
  return { key, provider: STORAGE_PROVIDER };
}

async function readPrivateObject(key) {
  const config = getStorageConfig();
  if (!config) {
    const error = new Error('Cloud object storage is not configured.');
    error.code = 'STORAGE_NOT_CONFIGURED';
    throw error;
  }
  const { response } = await storageRequest('GET', config.privateBucket, key);
  return Buffer.from(await response.arrayBuffer());
}

async function removeObject(provider, key, bucket) {
  if (provider !== STORAGE_PROVIDER || !key) return;
  await storageRequest('DELETE', bucket || getStorageConfig()?.publicBucket, key);
}

function getStorageBuckets() {
  const config = getStorageConfig();
  return config ? { publicBucket: config.publicBucket, privateBucket: config.privateBucket } : null;
}

module.exports = {
  STORAGE_PROVIDER,
  getStorageConfig,
  getStorageBuckets,
  storeImage,
  storePrivateImage,
  readPrivateObject,
  removeObject,
};
