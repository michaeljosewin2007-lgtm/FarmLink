ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS attachment_storage_key TEXT,
  ADD COLUMN IF NOT EXISTS attachment_storage_provider TEXT NOT NULL DEFAULT 'local';

ALTER TABLE crop_images
  ADD COLUMN IF NOT EXISTS storage_key TEXT,
  ADD COLUMN IF NOT EXISTS storage_provider TEXT NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS mime_type TEXT,
  ADD COLUMN IF NOT EXISTS size_bytes BIGINT;

ALTER TABLE farmer_profiles
  ADD COLUMN IF NOT EXISTS profile_photo_storage_key TEXT,
  ADD COLUMN IF NOT EXISTS profile_photo_storage_provider TEXT NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS profile_photo_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS profile_photo_size BIGINT;

ALTER TABLE buyer_profiles
  ADD COLUMN IF NOT EXISTS profile_photo_storage_key TEXT,
  ADD COLUMN IF NOT EXISTS profile_photo_storage_provider TEXT NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS profile_photo_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS profile_photo_size BIGINT;
