export function appendTranscript(currentValue, transcriptValue) {
  const current = String(currentValue ?? '');
  const transcript = String(transcriptValue ?? '').trim();
  if (!transcript) return current;
  if (!current) return transcript;
  return current + (/\\s$/.test(current) ? '' : ' ') + transcript;
}

const SUPPORTED_AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/m4a',
  'audio/x-m4a'
]);

export function isSupportedAudioMime(value) {
  const mime = String(value ?? '').split(';')[0].trim().toLowerCase();
  return SUPPORTED_AUDIO_TYPES.has(mime);
}
