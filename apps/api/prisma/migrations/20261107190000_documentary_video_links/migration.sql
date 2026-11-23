ALTER TABLE media_files ADD COLUMN external_url TEXT;
ALTER TABLE media_files DROP CONSTRAINT media_files_size_check;
ALTER TABLE media_files ADD CONSTRAINT media_files_size_check CHECK (
  (external_url IS NULL AND byte_size > 0 AND byte_size <= 104857600)
  OR (external_url IS NOT NULL AND external_url ~ '^https://www[.]youtube[.]com/watch[?]v=[A-Za-z0-9_-]{11}$' AND byte_size=0 AND kind='VIDEO' AND detected_mime='video/youtube')
);
CREATE UNIQUE INDEX media_files_artifact_id_external_url_key ON media_files(artifact_id,external_url);
