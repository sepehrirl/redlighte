import { appendTranscript, isSupportedAudioMime } from './voice-input-core.mjs?v=20261207-voice-2';

const MAX_RECORDING_MS = 60_000;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];

const messages = {
  fa: {
    hold: 'برای ضبط صدا نگه دار',
    recording: 'در حال ضبط… رها کن تا متن آماده شود',
    processing: 'در حال تبدیل صدا به متن…',
    unsupported: 'ضبط صدا در این مرورگر پشتیبانی نمی‌شود.',
    secure: 'برای استفاده از میکروفون باید اتصال امن HTTPS داشته باشی.',
    permission: 'دسترسی میکروفون داده نشد. مجوز مرورگر را بررسی کن.',
    failed: 'تبدیل صدا به متن انجام نشد. دوباره تلاش کن.',
    empty: 'صدایی برای تبدیل ثبت نشد.',
    tooLarge: 'حجم فایل ضبط‌شده بیش از حد مجاز است.',
    limit: 'حداکثر زمان ضبط رسید؛ در حال تبدیل صدا به متن…',
    noSpeech: 'متنی از صدا تشخیص داده نشد.',
    ready: 'متن به کادر پیام اضافه شد؛ قبل از ارسال بررسی‌اش کن.',
    login: 'برای استفاده از ورودی صوتی ابتدا وارد حساب ردلایت شو.',
    rate: 'درخواست‌ها زیاد است؛ کمی صبر کن و دوباره امتحان کن.',
    cancelled: 'ضبط لغو شد.'
  },
  en: {
    hold: 'Hold to record voice message',
    recording: 'Recording… release to transcribe',
    processing: 'Transcribing audio…',
    unsupported: 'Audio recording is not supported in this browser.',
    secure: 'Microphone access requires a secure HTTPS connection.',
    permission: 'Microphone permission was denied. Check your browser settings.',
    failed: 'Speech transcription failed. Please try again.',
    empty: 'No audio was recorded.',
    tooLarge: 'The recorded audio file exceeds the allowed size.',
    limit: 'Recording time limit reached; transcribing audio…',
    noSpeech: 'No speech was recognized.',
    ready: 'Text added to the message box. Review it before sending.',
    login: 'Sign in to Redlighte to use voice input.',
    rate: 'Too many requests. Wait a moment and try again.',
    cancelled: 'Recording cancelled.'
  }
};

function notify(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove('show'), 2600);
}

function getLanguage() {
  return String(document.documentElement.lang || '').toLowerCase().startsWith('fa') ? 'fa' : 'en';
}

function stopTracks(stream) {
  if (stream) stream.getTracks().forEach(track => track.stop());
}

function extensionForMime(mime) {
  const type = String(mime || '').split(';')[0].toLowerCase();
  if (type === 'audio/ogg') return 'ogg';
  if (type === 'audio/mp4' || type === 'audio/m4a' || type === 'audio/x-m4a') return 'm4a';
  if (type === 'audio/wav' || type === 'audio/x-wav') return 'wav';
  if (type === 'audio/mpeg' || type === 'audio/mp3') return 'mp3';
  if (type === 'audio/aac') return 'aac';
  return 'webm';
}

function initializeVoiceButton(button) {
  const form = button.closest('form');
  const input = form?.querySelector('textarea');
  if (!form || !input) return;

  const language = getLanguage();
  const copy = messages[language];
  let state = 'idle';
  let stream = null;
  let recorder = null;
  let chunks = [];
  let pointerId = null;
  let pointerHeld = false;
  let cancelRequested = false;
  let durationTimer = null;
  let keyboardHeld = false;

  const visualizer = document.createElement('span');
  visualizer.className = 'voice-visualizer';
  visualizer.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < 5; index++) {
    const bar = document.createElement('i');
    visualizer.append(bar);
  }
  button.append(visualizer);

  const updateState = next => {
    state = next;
    button.dataset.state = next;
    button.setAttribute('aria-pressed', String(next === 'requesting' || next === 'recording'));
    button.setAttribute('aria-busy', String(next === 'processing'));
    const label = next === 'recording' ? copy.recording : next === 'processing' ? copy.processing : copy.hold;
    button.setAttribute('aria-label', label);
    button.title = label;
  };

  const cleanup = () => {
    clearTimeout(durationTimer);
    durationTimer = null;
    stopTracks(stream);
    stream = null;
    recorder = null;
    chunks = [];
    pointerId = null;
    pointerHeld = false;
    cancelRequested = false;
    keyboardHeld = false;
    updateState('idle');
  };

  async function transcribe(blob) {
    if (!blob.size) {
      notify(copy.empty);
      cleanup();
      return;
    }
    if (blob.size > MAX_AUDIO_BYTES) {
      notify(copy.tooLarge);
      cleanup();
      return;
    }
    if (!isSupportedAudioMime(blob.type)) {
      notify(copy.unsupported);
      cleanup();
      return;
    }
    updateState('processing');
    const data = new FormData();
    data.append('audio', blob, 'redlighte-voice.' + extensionForMime(blob.type));
    try {
      const response = await fetch('/api/speech/transcribe', {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        body: data
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) throw new Error('UNAUTHORIZED');
        if (response.status === 429) throw new Error('RATE_LIMITED');
        if (response.status === 413) throw new Error('AUDIO_TOO_LARGE');
        throw new Error(result.code || 'TRANSCRIPTION_FAILED');
      }
      const transcript = typeof result.text === 'string' ? result.text.trim() : '';
      if (!transcript) {
        notify(copy.noSpeech);
        cleanup();
        return;
      }
      const nextValue = appendTranscript(input.value, transcript);
      input.value = nextValue;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus({ preventScroll: true });
      input.setSelectionRange(nextValue.length, nextValue.length);
      notify(copy.ready);
    } catch (error) {
      if (error.message === 'UNAUTHORIZED') notify(copy.login);
      else if (error.message === 'RATE_LIMITED') notify(copy.rate);
      else if (error.message === 'AUDIO_TOO_LARGE') notify(copy.tooLarge);
      else if (error.message === 'AUDIO_TYPE_UNSUPPORTED') notify(copy.unsupported);
      else notify(copy.failed);
    } finally {
      cleanup();
    }
  }

  async function beginRecording() {
    if (state !== 'idle') return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      notify(!window.isSecureContext ? copy.secure : copy.unsupported);
      return;
    }
    pointerHeld = true;
    cancelRequested = false;
    chunks = [];
    updateState('requesting');
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      if (!pointerHeld || cancelRequested) {
        cleanup();
        return;
      }
      const mimeType = MIME_CANDIDATES.find(type => window.MediaRecorder.isTypeSupported?.(type));
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorder.addEventListener('dataavailable', event => {
        if (event.data?.size) chunks.push(event.data);
      });
      recorder.addEventListener('error', () => {
        cancelRequested = true;
        notify(copy.failed);
        stopRecording(true);
      });
      recorder.addEventListener('stop', () => {
        stopTracks(stream);
        stream = null;
        const blob = new Blob(chunks, { type: recorder?.mimeType || mimeType || 'audio/webm' });
        chunks = [];
        recorder = null;
        if (cancelRequested) {
          cleanup();
          return;
        }
        transcribe(blob);
      });
      recorder.start(250);
      updateState('recording');
      durationTimer = setTimeout(() => {
        pointerHeld = false;
        pointerId = null;
        keyboardHeld = false;
        if (recorder?.state === 'recording') {
          updateState('processing');
          recorder.stop();
          notify(copy.limit);
        } else {
          cleanup();
        }
      }, MAX_RECORDING_MS);
    } catch (error) {
      cleanup();
      notify(error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError' ? copy.permission : copy.failed);
    }
  }

  function stopRecording(discard = false) {
    pointerHeld = false;
    if (discard) cancelRequested = true;
    clearTimeout(durationTimer);
    if (state === 'requesting') return;
    if (recorder && recorder.state !== 'inactive') {
      updateState(discard ? 'canceling' : 'processing');
      recorder.stop();
      return;
    }
    if (state !== 'idle' && state !== 'processing') cleanup();
  }

  button.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    if (state !== 'idle') return;
    pointerId = event.pointerId;
    try { button.setPointerCapture(event.pointerId); } catch {}
    beginRecording();
  });

  button.addEventListener('pointerup', event => {
    if (pointerId !== null && event.pointerId !== pointerId) return;
    if (pointerId === null && !pointerHeld) return;
    stopRecording(false);
  });

  button.addEventListener('pointercancel', event => {
    if (pointerId !== null && event.pointerId !== pointerId) return;
    stopRecording(true);
  });

  button.addEventListener('lostpointercapture', () => {
    if (state === 'requesting' || state === 'recording') stopRecording(true);
  });

  button.addEventListener('keydown', event => {
    if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
      event.preventDefault();
      keyboardHeld = true;
      beginRecording();
    }
  });

  button.addEventListener('keyup', event => {
    if ((event.key === ' ' || event.key === 'Enter') && keyboardHeld) {
      event.preventDefault();
      stopRecording(false);
    }
  });

  button.addEventListener('click', event => event.preventDefault());
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.dataset.state = 'idle';
  button.title = copy.hold;
}

document.querySelectorAll('[data-voice-input]').forEach(initializeVoiceButton);
