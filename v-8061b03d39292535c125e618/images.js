import { check } from './catalog.js';
export function createCanvas(width, height) {
  return Object.assign(document.createElement('canvas'), { width, height });
}
export function encode(canvas, type = 'image/png') {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('图片编码失败'))), type, 0.88),
  );
}
export async function loadImage(blob) {
  const image = new Image(),
    url = URL.createObjectURL(blob);
  try {
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw Error('图片无法解码');
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function fit(w, h, [x, y, width, height]) {
  const k = Math.min(width / w, height / h);
  return [x + (width - w * k) / 2, y + (height - h * k) / 2, w * k, h * k];
}

export async function normalize(file) {
  check(file.size <= 12 * 1024 * 1024, '单张图片上限 12 MiB');
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...b);
  const valid =
    (file.type === 'image/png' && signature.startsWith('\x89PNG\r\n\x1a\n')) ||
    (file.type === 'image/jpeg' && signature.startsWith('\xff\xd8\xff')) ||
    (file.type === 'image/webp' && signature.startsWith('RIFF') && signature.slice(8) === 'WEBP');
  check(valid, '仅接受 JPG、PNG 或 WebP');
  const source = await loadImage(file);
  const { naturalWidth: width, naturalHeight: height } = source;
  check(
    width * height <= 24000000 && Math.max(width, height) <= 12000,
    '请将照片缩小至 2400 万像素以内，最长边不超过 12000',
  );
  const scale = Math.min(1, 1600 / Math.max(width, height)),
    w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale));
  const c = createCanvas(w, h),
    ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  const mini = createCanvas(1, 1).getContext('2d');
  mini.drawImage(c, 0, 0, 1, 1);
  const rgb = Array.from(mini.getImageData(0, 0, 1, 1).data).slice(0, 3);
  // Fingerprint pixels before compression so file names and metadata do not affect duplicate checks.
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', ctx.getImageData(0, 0, w, h).data)),
  ).join('-');
  const bytes = await encode(c, 'image/webp');
  c.width = c.height = 0;
  return {
    bytes,
    meta: {
      name: file.name || '示例',
      width,
      height,
      w,
      h,
      rgb,
      hash,
      originalBytes: file.size,
      bytes: bytes.size,
    },
  };
}
// Future segmentation boundary. Current composition preserves the original background.
export async function cutout(bytes) {
  return { bytes, segmented: false };
}
