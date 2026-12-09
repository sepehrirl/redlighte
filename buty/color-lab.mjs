export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 1280;
export const MAX_UPLOAD_BYTES = 3_200_000;
export const SUPPORTED_FOCI = Object.freeze(['auto', 'nails', 'face', 'skin', 'hair', 'outfit', 'product']);

const $ = (id) => typeof document !== 'undefined' ? document.getElementById(id) : null;
const input = $('butyVisionUpload');
const preview = $('butyVisionPreview');
const status = $('butyVisionStatus');
const focusSelect = $('butyVisionFocus');
const analyzeButton = $('butyVisionAnalyze');
const removeButton = $('butyVisionRemove');
const resultMeta = $('butyVisionResultMeta');
const paletteNode = $('butyVisionPalette');
const transferNails = $('butyVisionToNails');
const transferMakeup = $('butyVisionToMakeup');
const transferStyle = $('butyVisionToStyle');

let selectedFile = null;
let selectedObjectUrl = null;
let latestPalette = [];

function setStatus(message, state = 'idle') {
  if (!status) return;
  status.textContent = message;
  status.dataset.state = state;
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خواندن تصویر ناموفق بود.'));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('فشرده‌سازی تصویر ناموفق بود.')), 'image/jpeg', quality);
  });
}

// The browser only resizes/compresses the upload. Subject detection and color analysis run on Cloudflare Workers AI.
async function prepareImage(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('مرورگر امکان آماده‌سازی تصویر را ندارد.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let blob = await canvasToBlob(canvas, 0.84);
    if (blob.size > MAX_UPLOAD_BYTES) blob = await canvasToBlob(canvas, 0.68);
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error('حجم تصویر پس از فشرده‌سازی هنوز زیاد است؛ تصویر کوچک‌تری انتخاب کن.');
    return readAsDataUrl(blob);
  } finally {
    bitmap.close?.();
  }
}

function renderPalette(result) {
  latestPalette = Array.isArray(result.palette) ? result.palette : [];
  if (resultMeta) {
    const confidence = { high: 'اطمینان بالا', medium: 'اطمینان متوسط', low: 'اطمینان محدود' }[result.confidence] || 'اطمینان محدود';
    const region = result.region ? `ناحیهٔ بررسی‌شده: ${result.region} · ${confidence}` : confidence;
    resultMeta.textContent = [region, result.notes].filter(Boolean).join(' — ');
  }
  if (!paletteNode) return;
  paletteNode.replaceChildren();
  if (!latestPalette.length) {
    const empty = document.createElement('p');
    empty.className = 'buty-vision-empty';
    empty.textContent = result.notes || 'ناحیهٔ مناسبی برای استخراج رنگ پیدا نشد. تصویر واضح‌تری انتخاب کن.';
    paletteNode.append(empty);
    return;
  }
  for (const color of latestPalette) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'buty-color-chip';
    chip.style.setProperty('--swatch', color.hex);
    chip.setAttribute('aria-label', `کپی رنگ ${color.label || color.hex}`);
    chip.innerHTML = '<span class="buty-color-swatch" aria-hidden="true"></span><span class="buty-color-label"></span><span class="buty-color-hex"></span>';
    chip.querySelector('.buty-color-label').textContent = color.label || 'رنگ';
    chip.querySelector('.buty-color-hex').textContent = color.hex;
    chip.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(color.hex);
        setStatus(`کد ${color.hex} کپی شد.`, 'success');
      } catch {
        setStatus('کپی خودکار در این مرورگر در دسترس نیست.', 'error');
      }
    });
    paletteNode.append(chip);
  }
}

async function analyzeSelectedImage() {
  if (!selectedFile) return setStatus('اول یک تصویر انتخاب کن.', 'error');
  if (selectedFile.size > MAX_FILE_BYTES) return setStatus('حجم تصویر باید حداکثر ۵ مگابایت باشد.', 'error');
  analyzeButton?.setAttribute('disabled', '');
  if (analyzeButton) analyzeButton.textContent = 'در حال تحلیل…';
  setStatus('تصویر در حال آماده‌سازی و ارسال امن به Cloudflare Workers AI است…', 'loading');
  if (paletteNode) paletteNode.replaceChildren();
  if (resultMeta) resultMeta.textContent = '';
  try {
    const image = await prepareImage(selectedFile);
    const response = await fetch('/api/buty/vision', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image, focus: SUPPORTED_FOCI.includes(focusSelect?.value) ? focusSelect.value : 'auto' })
    });
    if (response.status === 401) {
      const next = encodeURIComponent('/buty/');
      window.location.replace(`/account/?next=${next}`);
      return;
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'تحلیل تصویر انجام نشد.');
    renderPalette(payload);
    setStatus(latestPalette.length ? 'تحلیل ناحیهٔ انتخاب‌شده کامل شد. برای کپی هر رنگ روی آن بزن.' : 'تحلیل انجام شد، اما رنگ قابل اتکایی در ناحیه پیدا نشد.', latestPalette.length ? 'success' : 'warning');
  } catch (error) {
    setStatus(error?.message || 'خطایی در تحلیل تصویر رخ داد.', 'error');
  } finally {
    analyzeButton?.removeAttribute('disabled');
    if (analyzeButton) analyzeButton.textContent = 'تحلیل با هوش مصنوعی';
  }
}

function transferPalette(targetId, sectionId, mode) {
  if (!latestPalette.length) return setStatus('اول تصویر را تحلیل کن تا پالت رنگ آماده شود.', 'error');
  document.querySelector(`[data-buty-mode="${mode}"]`)?.click();
  const field = $(targetId);
  if (field) field.value = latestPalette.map(item => `${item.label || 'رنگ'} ${item.hex}`).join('، ');
  const section = $(sectionId);
  section?.removeAttribute('hidden');
  section?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setStatus('پالت رنگ به استودیوی انتخاب‌شده منتقل شد.', 'success');
}

input?.addEventListener('change', () => {
  const file = input.files?.[0] || null;
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_FILE_BYTES) {
    input.value = '';
    selectedFile = null;
    setStatus('فقط تصویر JPG، PNG یا WebP تا ۵ مگابایت پذیرفته می‌شود.', 'error');
    return;
  }
  selectedFile = file;
  if (selectedObjectUrl) URL.revokeObjectURL(selectedObjectUrl);
  selectedObjectUrl = URL.createObjectURL(file);
  if (preview) {
    preview.src = selectedObjectUrl;
    preview.hidden = false;
  }
  latestPalette = [];
  if (paletteNode) paletteNode.replaceChildren();
  if (resultMeta) resultMeta.textContent = '';
  setStatus('تصویر آماده است. ناحیهٔ مورد نظر را انتخاب و تحلیل را شروع کن.');
});

analyzeButton?.addEventListener('click', analyzeSelectedImage);
removeButton?.addEventListener('click', () => {
  selectedFile = null;
  input.value = '';
  if (selectedObjectUrl) URL.revokeObjectURL(selectedObjectUrl);
  selectedObjectUrl = null;
  if (preview) { preview.removeAttribute('src'); preview.hidden = true; }
  latestPalette = [];
  if (paletteNode) paletteNode.replaceChildren();
  if (resultMeta) resultMeta.textContent = '';
  setStatus('تصویری انتخاب نشده است.');
});
transferNails?.addEventListener('click', () => transferPalette('butyNailPalette', 'butyNailPanel', 'nails'));
transferMakeup?.addEventListener('click', () => transferPalette('butyMakeupPalette', 'butyMakeupPanel', 'makeup'));
transferStyle?.addEventListener('click', () => transferPalette('butyStyleColors', 'butyStylePanel', 'style'));

if (typeof window !== 'undefined') window.addEventListener('pagehide', () => {
  if (selectedObjectUrl) URL.revokeObjectURL(selectedObjectUrl);
});
