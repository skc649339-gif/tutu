import { createCanvas, loadImage, encode } from './images.js';
import { cutout, fit } from './images.js';
import { inspect } from './quality.js';

const family = {
  无衬线: '"Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans CJK JP", "PingFang SC", sans-serif',
  宋体: 'SimSun, "Noto Serif CJK JP", serif',
  等宽: 'Consolas, "DejaVu Sans Mono", "Noto Sans CJK JP", monospace',
};

function background(c, t, vision) {
  const [a, b] = t.background;
  const grad = c.createLinearGradient(0, 0, 1, 1);
  grad.addColorStop(0, a);
  grad.addColorStop(1, b);
  c.fillStyle = grad;
  c.fillRect(0, 0, 1, 1);
  c.fillStyle = '#ffffff75';
  c.beginPath();
  switch (t.scene) {
    case 'leaf':
      c.ellipse(0.54, 0.59, 0.39, 0.278, -0.34, 0, 2 * Math.PI);
      c.fill();
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.fillStyle = t.ink + '18';
        c.ellipse(0.91 - i * 0.045, 0.43 + i * 0.085, 0.14, 0.04, -0.6 - i * 0.22, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case 'arch':
      c.roundRect(0.18, 0.28, 0.64, 0.73, [0.32, 0.32, 0, 0]);
      c.fill();
      break;
    case 'wave':
      c.moveTo(0, 0.52);
      c.bezierCurveTo(0.3, 0.21, 0.65, 0.8, 1, 0.42);
      c.lineTo(1, 1);
      c.lineTo(0, 1);
      c.fill();
      break;
    case 'grid':
      for (let i = 0; i < 16; i++) {
        c.fillRect(i / 15, 0.3, 0.002, 0.7);
        c.fillRect(0, 0.3 + i / 15, 1, 0.002);
      }
      break;
    case 'sun':
      c.arc(0.66, 0.49, 0.37, 0, 2 * Math.PI);
      c.fill();
      break;
  }
  if (vision.tint) {
    c.fillStyle = 'rgba(' + vision.tint.join(',') + ',.22)';
    c.fillRect(0, 0, 1, 1);
  }
}

export async function render({ provider, photo, reference, brand, template, fields, copy, size }) {
  const { width: W, height: H } = size;
  const canvas = createCanvas(W, H),
    c = canvas.getContext('2d');
  const layout = { width: W, height: H };
  for (const k of ['title', 'tags', 'product', 'bar'])
    layout[k] = template[k].map((v, i) => v * (i % 2 ? H : W));
  const vision = await provider.vision({
    photo: photo.meta,
    source: photo.bytes,
    reference: reference?.meta,
    referenceBytes: reference?.bytes,
  });
  c.save();
  c.scale(W, H);
  background(c, template, vision);
  c.restore();
  const { bytes, segmented } = await cutout(photo.bytes);
  const { box, mock } = await provider.image({
    context: c,
    bytes,
    slot: layout.product,
    vision,
    template,
    copy,
  });
  const ink = brand?.color || template.ink;
  const light =
    Number.parseInt(ink.slice(1, 3), 16) * 0.299 +
      Number.parseInt(ink.slice(3, 5), 16) * 0.587 +
      Number.parseInt(ink.slice(5), 16) * 0.114 >
    158;
  let small = false;
  function label(value, [x, y, w, h], max, bold = false, color = ink, align = 'left') {
    if (!value) return;
    let px = Math.min(h * 0.83, max * W);
    const set = () => {
      c.font = (bold ? 'bold ' : '') + px + 'px ' + family[brand?.font || '无衬线'];
    };
    set();
    const measure = c.measureText(value).width;
    px *= Math.min(1, w / Math.max(1, measure));
    set();
    if (px < 15) small = true;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(value, x + (align === 'center' ? w / 2 : align === 'right' ? w : 0), y + h * 0.5, w);
  }
  function pill(rect, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(...rect, rect[3] * 0.5);
    c.fill();
  }
  const [x, y, w, h] = layout.title;
  if (light) {
    c.fillStyle = '#132326';
    c.fillRect(0, 0, W, H * 0.3);
  }
  label(copy.title, [x, y, w, h * 0.6], 0.072, true);
  label(copy.subtitle, [x, y + h * 0.63, w, h * 0.35], 0.032);
  if (brand?.logo) {
    const logo = await loadImage(brand.logo);
    c.drawImage(logo, ...fit(logo.width, logo.height, [W * 0.79, y, 0.15 * W, 0.092 * H]));
  } else label(brand?.name || 'TUTU', [0.765 * W, y, 0.175 * W, 0.048 * H], 0.024, true, ink, 'right');
  const [tx, ty, tw, th] = layout.tags;
  const tags = copy.tags.length ? copy.tags : [fields.language === 'en' ? template.en : template.zh];
  const part = tw / tags.length;
  tags.forEach((v, i) => {
    const width = Math.min(part - 0.012 * W, Math.max(W * 0.14, (Array.from(v).length + 2) * W * 0.032));
    const left =
      tx +
      i *
        Math.min(
          part,
          W * 0.01 + Math.max(...tags.map((t) => Math.max(0.14, (Array.from(t).length + 2) * 0.032))) * W,
        );
    pill([left, ty, width, th * 0.9], ink);
    label(
      (template.icons ? '✓ ' : '') + v,
      [left + W * 0.012, ty, width - W * 0.024, th * 0.9],
      0.024,
      true,
      light ? '#142023' : 'white',
      'center',
    );
  });
  const [bx, by, bw, bh] = layout.bar;
  pill(layout.bar, light ? '#132326' : '#ffffffcb');
  label(
    copy.params || (fields.language === 'en' ? template.en : template.zh),
    [bx + 0.03 * W, by, bw * (copy.price ? 0.68 : 0.93), bh],
    0.027,
    true,
  );
  label(copy.price, [bx + bw * 0.735, by, bw * 0.23, bh], 0.042, true, ink, 'right');
  c.font = 'bold 14px sans-serif';
  c.textAlign = 'right';
  c.textBaseline = 'middle';
  c.fillStyle = '#273836';
  c.fillText('MOCK  /  TUTU', W * 0.938, H * 0.97);
  const quality = inspect({ template, fields, copy, box, layout, small });
  const png = await encode(canvas);
  canvas.width = canvas.height = 0;
  return {
    png,
    details: { ...size, box, layout, quality, segmented, mock, vision },
  };
}
