export function isImageMimeType(mimeType?: string | null) {
  return (mimeType ?? '').startsWith('image/');
}

export function isAudioMimeType(mimeType?: string | null) {
  const normalized = (mimeType ?? '').toLowerCase();
  return (
    normalized.startsWith('audio/') ||
    normalized === 'application/ogg' ||
    normalized.endsWith('/ogg')
  );
}

export function isVideoMimeType(mimeType?: string | null) {
  return (mimeType ?? '').startsWith('video/');
}
