export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 16_000_000;
const MAX_SAMPLE_EDGE = 96;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function extractPaletteFromPixels(pixels, limit = 5) {
  if (!pixels || typeof pixels.length !== 'number' || pixels.length === 0 || pixels.length % 4 !== 0) return [];
  const safeLimit = Math.min(8, Math.max(1, Math.floor(Number(limit) || 5)));
  const buckets = new Map();

  for (let index = 0; index < pixels.length; index += 4) {
    const alpha = Number(pixels[index + 3]);
    if (!Number.isFinite(alpha) || alpha < 96) continue;
    const red = Number(pixels[index]);
    const green = Number(pixels[index + 1]);
    const blue = Number(pixels[index + 2]);
    if (![red, green, blue].every(Number.isFinite)) continue;

    const key = [red >> 5, green >> 5, blue >> 5].join(':');
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { red: 0, green: 0, blue: 0, count: 0 };
      buckets.set(key, bucket);
    }
    bucket.red += red;
    bucket.green += green;
    bucket.blue += blue;
    bucket.count++;
  }

  return [...buckets.values()]
    .sort((left, right) => right.count - left.count)
    .slice(0, safeLimit)
    .map(bucket => {
      const channels = [
        Math.round(bucket.red / bucket.count),
        Math.round(bucket.green / bucket.count),
        Math.round(bucket.blue / bucket.count)
      ];
      return {
        hex: '#' + channels.map(value => value.toString(16).padStart(2, '0')).join(''),
        count: bucket.count
      };
    });
}

function initializeColorLab() {
  const input = document.querySelector('#butyVisionUpload');
  const preview = document.querySelector('#butyVisionPreview');
  const analyzeButton = document.querySelector('#butyColorAnalyze');
  const removeButton = document.querySelector('#butyColorRemove');
  const paletteContainer = document.querySelector('#butyColorPalette');
  const copyButton = document.querySelector('#butyColorCopyAll');
  const useMakeupButton = document.querySelector('#butyColorUseMakeup');
  const useStyleButton = document.querySelector('#butyColorUseStyle');
  const status = document.querySelector('#butyVisionStatus');

  if (!input || !preview || !analyzeButton || !removeButton || !paletteContainer || !status) return;

  let selectedFile = null;
  let previewUrl = '';
  let palette = [];

  const setStatus = message => {
    status.textContent = message;
  };

  function clearPalette() {
    palette = [];
    paletteContainer.replaceChildren();
    paletteContainer.hidden = true;
    if (copyButton) copyButton.disabled = true;
    if (useMakeupButton) useMakeupButton.disabled = true;
    if (useStyleButton) useStyleButton.disabled = true;
  }

  function clearSelection() {
    selectedFile = null;
    input.value = '';
    preview.removeAttribute('src');
    preview.hidden = true;
    analyzeButton.disabled = true;
    removeButton.hidden = true;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    clearPalette();
    setStatus('تصویری انتخاب نشده است.');
  }

  function renderPalette(items) {
    paletteContainer.replaceChildren();
    items.forEach((item, index) => {
      const card = document.createElement('div');
      card.className = 'buty-color-card';
      const chip = document.createElement('span');
      chip.className = 'buty-color-chip';
      chip.style.backgroundColor = item.hex;
      chip.setAttribute('aria-hidden', 'true');
      const label = document.createElement('strong');
      label.textContent = item.hex.toUpperCase();
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'کپی رنگ';
      copy.setAttribute('aria-label', 'کپی رنگ ' + item.hex);
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(item.hex);
          setStatus('رنگ ' + item.hex + ' کپی شد.');
        } catch {
          setStatus('کپی در این مرورگر در دسترس نیست.');
        }
      });
      card.append(chip, label, copy);
      paletteContainer.append(card);
    });
    paletteContainer.hidden = items.length === 0;
    if (copyButton) copyButton.disabled = items.length === 0;
    if (useMakeupButton) useMakeupButton.disabled = items.length === 0;
    if (useStyleButton) useStyleButton.disabled = items.length === 0;
  }

  async function analyzeSelectedImage() {
    if (!selectedFile) return;
    analyzeButton.disabled = true;
    clearPalette();
    setStatus('در حال استخراج رنگ‌ها روی همین دستگاه…');
    let bitmap;
    try {
      if (typeof createImageBitmap !== 'function') throw new Error('UNSUPPORTED_IMAGE_DECODER');
      bitmap = await createImageBitmap(selectedFile);
      if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
        throw new Error('IMAGE_DIMENSIONS_NOT_SUPPORTED');
      }
      const scale = Math.min(1, MAX_SAMPLE_EDGE / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('CANVAS_UNAVAILABLE');
      context.drawImage(bitmap, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height).data;
      palette = extractPaletteFromPixels(pixels, 5);
      if (!palette.length) throw new Error('NO_COLORS_FOUND');
      renderPalette(palette);
      setStatus('پنج رنگ غالب استخراج شد؛ می‌توانی آن‌ها را کپی کنی یا به استودیو بفرستی.');
    } catch (error) {
      clearPalette();
      const messages = {
        UNSUPPORTED_IMAGE_DECODER: 'این مرورگر امکان پردازش محلی این تصویر را ندارد.',
        IMAGE_DIMENSIONS_NOT_SUPPORTED: 'ابعاد تصویر بیش از حد بزرگ است؛ تصویر کوچک‌تری انتخاب کن.',
        CANVAS_UNAVAILABLE: 'پردازش تصویر در این مرورگر در دسترس نیست.',
        NO_COLORS_FOUND: 'رنگ قابل استفاده‌ای از تصویر استخراج نشد.'
      };
      setStatus(messages[error?.message] || 'پردازش تصویر انجام نشد؛ فرمت یا فایل دیگری را امتحان کن.');
    } finally {
      if (bitmap && typeof bitmap.close === 'function') bitmap.close();
      analyzeButton.disabled = !selectedFile;
    }
  }

  function transferPaletteToStudio(mode) {
    if (!palette.length) return;
    const chatCard = document.querySelector('#butyChatCard');
    if (chatCard?.hidden) {
      setStatus('برای انتقال پالت به استودیو، ابتدا وارد حساب Redlighte شو.');
      return;
    }
    const card = document.querySelector('.buty-tool-card[data-buty-mode="' + mode + '"]');
    const target = document.querySelector(mode === 'makeup' ? '#butyMakeupPalette' : '#butyStyleColors');
    if (!card || !target) {
      setStatus('استودیوی مورد نظر در دسترس نیست.');
      return;
    }
    card.click();
    target.value = palette.map(item => item.hex.toUpperCase()).join(', ');
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.focus();
    setStatus('پالت به متن استودیو اضافه شد؛ پیش از ارسال می‌توانی آن را ویرایش کنی.');
  }

  input.addEventListener('change', () => {
    const file = input.files?.[0];
    clearPalette();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    selectedFile = null;
    preview.hidden = true;
    analyzeButton.disabled = true;
    removeButton.hidden = true;

    if (!file) {
      setStatus('تصویری انتخاب نشده است.');
      return;
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      input.value = '';
      setStatus('فقط تصویرهای JPG، PNG یا WebP پذیرفته می‌شوند.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      input.value = '';
      setStatus('حجم تصویر باید حداکثر ۵ مگابایت باشد.');
      return;
    }

    selectedFile = file;
    previewUrl = URL.createObjectURL(file);
    preview.src = previewUrl;
    preview.hidden = false;
    analyzeButton.disabled = false;
    removeButton.hidden = false;
    setStatus('تصویر انتخاب شد؛ برای استخراج رنگ‌ها دکمه را بزن.');
  });

  analyzeButton.addEventListener('click', analyzeSelectedImage);
  removeButton.addEventListener('click', clearSelection);
  if (copyButton) {
    copyButton.addEventListener('click', async () => {
      if (!palette.length) return;
      try {
        await navigator.clipboard.writeText(palette.map(item => item.hex.toUpperCase()).join(', '));
        setStatus('پالت رنگ کپی شد.');
      } catch {
        setStatus('کپی در این مرورگر در دسترس نیست.');
      }
    });
  }
  if (useMakeupButton) useMakeupButton.addEventListener('click', () => transferPaletteToStudio('makeup'));
  if (useStyleButton) useStyleButton.addEventListener('click', () => transferPaletteToStudio('style'));
  window.addEventListener('pagehide', () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  });
}

if (typeof document !== 'undefined') initializeColorLab();
