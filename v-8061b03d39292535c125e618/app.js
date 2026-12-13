import { request, upload, wake } from './studio.js';
import { get } from './db.js';
const sampleURL = URL.createObjectURL(await request('sample'));
function storedImage(id, alt = '') {
  const image = new Image();
  image.alt = alt;
  get('photos', id).then((p) => {
    if (!image.isConnected || !p) return;
    const url = URL.createObjectURL(p.bytes);
    image.onload = image.onerror = () => URL.revokeObjectURL(url);
    image.src = url;
  });
  return image;
}
// Reuse Blob URLs while polling one view, then release them when switching jobs.
const urls = new Map();
async function hydrate(job) {
  for (const item of job.items)
    for (const r of item.results) {
      if (!urls.has(r.key)) {
        const blob = await get('outputs', r.key);
        if (!blob) throw Error('本机结果不可用');
        urls.set(r.key, URL.createObjectURL(blob));
      }
      r.url = urls.get(r.key);
    }
  return job;
}
const $ = (id) => document.getElementById(id);
const icons = {
  upload: 'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
  plus: 'M12 5v14M5 12h14',
  clock: 'M3 12a9 9 0 1 0 9-9 9 9 0 0 0-8 5M3 3v5h5m4-1v5l3 2',
  image: 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M16 9h.1',
  layers: 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  box: 'm3 7 9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M8 5l9 5',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  spark: 'm10 3 2.5 7L20 13l-7.5 2.5L10 23l-2.5-7.5L1 13l6.5-3ZM19 2v6m-3-3h6',
};
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[el.dataset.icon] + '"/></svg>';
});
const element = (tag, txt = '', cls = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = txt;
  return e;
};
const action = (name, fn, cls = '') => {
  const b = element('button', name, cls);
  b.onclick = fn;
  return b;
};
const img = (src, alt = '') => {
  const i = new Image();
  i.loading = 'lazy';
  i.src = src;
  i.alt = alt;
  return i;
};

let toastTimer;
function notify(message) {
  if ($('modal').open) {
    $('content').querySelector('.error')?.remove();
    $('content').prepend(element('p', message, 'warn error'));
    $('modal').scrollTop = 0;
    return;
  }
  clearTimeout(toastTimer);
  $('toast').hidden = false;
  $('toast').textContent = message;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3600);
}
window.onunhandledrejection = (e) => {
  notify(e.reason.message || '请重试');
};
function modal(title, ...children) {
  $('dialogTitle').textContent = title;
  $('content').replaceChildren(...children);
  if (!$('modal').open) $('modal').showModal();
  $('modal').scrollTop = 0;
}
$('close').onclick = () => $('modal').close();
const { templates, sizes, fonts, provider, favorites } = await request('templates');
let templateId = templates[0].id,
  mode = 'main',
  style = 0,
  photos = [],
  reference = null,
  filter = false;
let timer,
  revision = 0,
  active = null,
  poll,
  brands = [],
  loading = 0;
const thumbs = new Map();
const fields = ['name', 'color', 'price', 'params', 'features', 'category', 'language', 'title', 'subtitle'];
function options() {
  const data = Object.fromEntries(fields.map((key) => [key, $(key).value]));
  data.features = data.features
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    fields: data,
    mode,
    templateId,
    style,
    brandId: $('brand').value,
    referenceId: reference?.id,
    photos: photos.map((p) => p.id),
  };
}
const example = {
  name: '森野随行杯',
  subtitle: '把自然，带在身边',
  color: '松林绿',
  features: ['轻巧随行', '旋盖设计'],
  params: '500 mL   /   日常系列',
  price: '69',
};
function refresh() {
  const turn = ++revision;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const config = options();
    const demo = !photos.length;
    if (
      demo &&
      !fields.some((k) => !['category', 'language'].includes(k) && $(k).value) &&
      config.fields.language === 'zh'
    )
      config.fields = { ...config.fields, ...example };
    try {
      const blob = await request('preview', { ...config, photoId: photos[0]?.id, size: $('size').value });
      if (turn !== revision) return;
      const preview = $('preview');
      if (preview.src.startsWith('blob:')) URL.revokeObjectURL(preview.src);
      preview.src = URL.createObjectURL(blob);
      $('stageTitle').textContent = demo ? '样图预览' : '排版预览';
      $('which').textContent =
        templates.find((t) => t.id === templateId).name + '  /  ' + (demo ? '示例商品' : photos[0].name);
    } catch (e) {
      if (turn === revision) notify(e.message);
    }
  }, 180);
}
function switchMode(next) {
  mode = next;
  for (const id of ['main', 'detail']) $(id).setAttribute('aria-pressed', id === mode);
  $('modeHint').textContent =
    next === 'detail' ? '一张照片一屏，按上传顺序排版，重复图不出图' : '可一次导入 100 张，每张独立出图';
}
for (const id of ['main', 'detail']) $(id).onclick = () => switchMode(id);
for (const key of fields)
  $(key).oninput = () => {
    style = 0;
    refresh();
  };
for (const s of sizes) {
  $('size').add(new Option(s.name + ' · ' + s.width + '×' + s.height, s.id));
  $('exports').append(element('span', '✓ ' + s.width + ' × ' + s.height));
}
$('size').onchange = refresh;
$('brand').onchange = refresh;
$('zoom').onclick = () => {
  const image = img($('preview').src);
  image.className = 'big';
  modal('排版预览 · Mock', image);
};
$('engine').textContent = provider;
function library() {
  const grid = $('templates');
  grid.replaceChildren();
  for (const t of [...templates].sort(
    (a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)),
  )) {
    const liked = favorites.includes(t.id);
    if (filter && !liked) continue;
    const tile = element('div', '', 'tile');
    const choose = action(
      t.name,
      () => {
        templateId = t.id;
        library();
        refresh();
      },
      'pick',
    );
    choose.setAttribute('aria-pressed', templateId === t.id);
    choose.title = t.category;
    const thumb = img(thumbs.get(t.id) || sampleURL);
    choose.prepend(thumb);
    const star = action(
      liked ? '♥' : '♡',
      async () => {
        const updated = await request('templates/' + t.id + '/favorite', {});
        favorites.splice(0, favorites.length, ...updated);
        library();
      },
      'star',
    );
    star.setAttribute('aria-label', '收藏' + t.name);
    star.setAttribute('aria-pressed', liked);
    tile.append(choose, star);
    grid.append(tile);
  }
  if (!grid.children.length) grid.append(element('small', '还没有收藏'));
}
$('only').onclick = () => {
  filter = !filter;
  $('only').setAttribute('aria-pressed', filter);
  library();
};
async function makeThumbs() {
  for (const t of templates) {
    const blob = await request('preview', { templateId: t.id, fields: { ...example, title: t.zh } });
    thumbs.set(t.id, URL.createObjectURL(blob));
  }
  library();
}
function strip() {
  $('strip').replaceChildren(
    ...photos.map((p, i) => {
      const b = action('', () => {
        photos.splice(i, 1);
        strip();
      });
      b.title = '移除 ' + p.name + (p.width ? ' · ' + p.width + '×' + p.height : '');
      b.append(storedImage(p.id, p.name), element('span', '×'));
      return b;
    }),
  );
  $('refText').textContent = reference?.name || '添加参考图，提取背景配色';
  $('clearRef').hidden = !reference;
  refresh();
}
async function add(files) {
  if (loading) return;
  if (photos.length + files.length > 100) return notify('最多选择 100 张');
  loading++;
  $('generate').disabled = true;
  const bad = [];
  try {
    for (const file of files) {
      try {
        photos.push(await upload(file));
      } catch (e) {
        bad.push(file.name + ' ' + e.message);
      }
    }
    strip();
    if (bad.length) notify(bad.length + ' 张失败 · ' + bad[0]);
  } finally {
    loading--;
    $('generate').disabled = false;
  }
}
$('photos').onchange = async (e) => {
  const files = Array.from(e.target.files);
  e.target.value = '';
  await add(files);
};
$('drop').ondragover = (e) => {
  e.preventDefault();
  $('drop').classList.add('over');
};
$('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = (e) => {
  e.preventDefault();
  $('drop').ondragleave();
  add(Array.from(e.dataTransfer.files));
};
for (const el of document.querySelectorAll('label[tabindex]'))
  el.onkeydown = (e) => {
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      el.click();
    }
  };
$('refFile').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) {
    try {
      reference = await upload(f);
    } catch (e) {
      return notify(e.message);
    }
    strip();
  }
};
$('clearRef').onclick = () => {
  reference = null;
  strip();
};
$('demo').onclick = async () => {
  const f = new File([await request('sample')], '森野随行杯.png', { type: 'image/png' });
  if (!photos.length) for (const [k, v] of Object.entries(example)) if (!$(k).value) $(k).value = v;
  await add([f]);
};
$('propose').onclick = async () => {
  let copies;
  try {
    copies = await request('copy', options());
  } catch (e) {
    return notify(e.message);
  }
  modal(
    '文案方案',
    element('p', '已填写的主副标题会优先保留。留空可查看不同方案。'),
    ...copies.map((item, i) => {
      const button = action(
        '',
        () => {
          style = i;
          $('modal').close();
          refresh();
          notify('已套用方案 ' + (i + 1));
        },
        'option',
      );
      button.append(
        element('strong', i + 1 + '　' + item.title),
        element('p', item.subtitle),
        element('small', [...item.tags, item.params, item.price].filter(Boolean).join('  /  ')),
      );
      return button;
    }),
  );
};

async function loadBrands(selected) {
  brands = await request('brands');
  $('brand').replaceChildren(new Option('跟随模板', ''), ...brands.map((b) => new Option(b.name, b.id)));
  $('brand').value = selected || '';
  refresh();
}
function brandForm(item = {}) {
  modal('品牌资产');
  const form = element('form');
  function field(name, input) {
    const label = element('label', name);
    label.append(input);
    form.append(label);
    return input;
  }
  const name = field('品牌名', element('input'));
  name.value = item.name || '';
  name.required = true;
  name.maxLength = 24;
  const color = field('品牌色', element('input'));
  color.type = 'color';
  color.value = item.color || '#174c39';
  const font = field('字体', element('select'));
  fonts.forEach((f) => font.add(new Option(f, f)));
  font.value = item.font || fonts[0];
  const logo = field('Logo 图片', element('input'));
  logo.type = 'file';
  logo.accept = 'image/jpeg,image/png,image/webp';
  const clear = field('移除已有 Logo', element('input'));
  clear.type = 'checkbox';
  clear.parentNode.hidden = !item.logoId;
  const submit = element('button', item.id ? '保存修改' : '新增并套用', 'primary');
  form.append(submit);
  form.onsubmit = async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const logoId = logo.files.length
        ? (await upload(logo.files[0])).id
        : clear.checked
          ? null
          : item.logoId;
      const b = await request(
        'brands' + (item.id ? '/' + item.id : ''),
        { name: name.value, color: color.value, font: font.value, logoId },
        item.id ? 'PUT' : 'POST',
      );
      await loadBrands(b.id);
      $('modal').close();
    } catch (e) {
      notify(e.message);
    } finally {
      submit.disabled = false;
    }
  };
  $('content').append(form);
  for (const b of brands) {
    const row = element('div', '', 'row');
    if (b.logoId) row.append(storedImage(b.logoId));
    const title = element('div', b.name + ' · ' + b.font);
    title.style.borderLeft = '7px solid ' + b.color;
    title.style.paddingLeft = '8px';
    row.append(
      title,
      action('编辑', () => brandForm(b)),
      action('删除', async () => {
        if (!confirm('删除品牌？历史成图仍会保留。')) return;
        await request('brands/' + b.id, null, 'DELETE');
        await loadBrands();
        brandForm();
      }),
    );
    $('content').append(row);
  }
}
$('brands').onclick = () => brandForm();
const states = {
  queued: '排队中',
  running: '合成中',
  done: '完成',
  failed: '失败',
  paused: '已暂停',
  review: '待复核',
  partial: '部分失败',
};
const stamp = (t) => new Date(t).toLocaleTimeString('zh-CN', { hour12: false });
function display(job) {
  $('logs').dataset.job = job.id;
  $('empty').hidden = true;
  $('progress').hidden = false;
  $('progress').value = job.progress;
  $('pause').hidden = job.progress === 100;
  $('pause').textContent = job.state === 'paused' ? '继续' : '暂停';
  $('count').textContent = job.progress + '% · ' + states[job.state];
  $('logs').replaceChildren(
    ...job.items.map((item, i) => {
      const row = element('div', '', 'row'),
        body = element('div');
      const first = item.results[0];
      if (first) {
        const picture = img(first.url, '查看第 ' + (i + 1) + ' 张');
        const view = action('', () => {
          const large = img(first.url);
          large.className = 'big';
          const options = element('div', '', 'rail');
          for (const r of item.results)
            options.append(
              action(r.width + '×' + r.height, () => {
                large.src = r.url;
              }),
            );
          modal(item.name, options, large);
        });
        view.append(picture);
        row.append(view);
      }
      body.append(
        element('strong', i + 1 + ' · ' + item.name),
        element(
          'small',
          stamp(item.start || job.stamp) +
            '　' +
            states[item.status] +
            '　' +
            ((item.elapsed || 0) / 1000).toFixed(2) +
            ' 秒' +
            (item.attempts > 1 ? ' · 重试 1 次' : ''),
        ),
      );
      if (first)
        body.append(
          element('small', '质检 ' + Math.min(...item.results.map((r) => r.quality.score)) + ' 分 · Mock'),
        );
      if (item.reason) body.append(element('p', item.reason, 'warn'));
      for (const result of item.results) {
        const a = element('a', result.width + '×' + result.height);
        a.href = result.url;
        a.download = 'mock-' + (i + 1) + '-' + result.id + '.png';
        body.append(a);
      }
      row.append(body);
      return row;
    }),
  );
  const { done, review, failed, total } = job.summary;
  $('summary').textContent =
    job.progress === 100
      ? '共 ' + total + ' 张 · 完成 ' + done + ' · 复核 ' + review + ' · 失败 ' + failed
      : '';
}
async function watch(id) {
  clearTimeout(poll);
  if (active !== id && !$('modal').open) {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
  }
  active = id;
  const job = await hydrate(await request('jobs/' + id));
  if (id !== active) return;
  if (
    job.state === 'paused' ||
    job.progress === 100 ||
    $('count').textContent !== job.progress + '% · ' + states[job.state] ||
    $('logs').dataset.job !== id
  )
    display(job);
  if (job.progress < 100 && job.state !== 'paused') poll = setTimeout(() => watch(id), 160);
}
$('pause').onclick = async () => {
  const command = $('pause').textContent === '继续' ? 'resume' : 'pause';
  await request('jobs/' + active + '/' + command, {});
  await watch(active);
};
$('generate').onclick = async () => {
  if (!photos.length) {
    $('drop').focus();
    return notify('请先上传商品图，或点击试用示例');
  }
  $('generate').disabled = true;
  try {
    const { id } = await request(photos.length === 1 ? 'generate' : 'batch', options());
    await watch(id);
    $('logs').parentElement.scrollIntoView({ block: 'nearest' });
  } catch (e) {
    notify(e.message);
  } finally {
    $('generate').disabled = false;
  }
};
async function restore(id) {
  const job = await request('jobs/' + id + '/restore', {});
  const cfg = job.config;
  photos = job.items.map((item) => ({ id: item.photo, name: item.name }));
  reference = cfg.referenceId ? { id: cfg.referenceId, name: '历史参考图' } : null;
  for (const k of fields) $(k).value = cfg.fields[k];
  style = cfg.style;
  templateId = cfg.template.id;
  switchMode(cfg.mode);
  $('brand').value = cfg.brand?.id || '';
  library();
  strip();
  $('modal').close();
  await watch(id);
  notify('已回滚，历史成图可下载。重新生成使用当前品牌库。');
}
$('history').onclick = async () => {
  const { jobs } = await request('jobs');
  const chosen = new Set();
  const compare = action(
    '并排对比两版',
    async () => {
      if (chosen.size !== 2) return notify('请选择两版');
      const pair = element('div', '', 'pair');
      for (const id of chosen) {
        const job = await hydrate(await request('jobs/' + id));
        const col = element('div');
        col.append(
          element('h3', job.config.copy.title),
          element('small', new Date(job.stamp).toLocaleString() + ' · ' + job.config.template.name),
        );
        for (const item of job.items)
          if (item.results.length) col.append(img(item.results[0].url, item.name));
        pair.append(col);
      }
      modal('版本对比', pair);
    },
    'primary',
  );
  modal('历史版本', jobs.length ? compare : element('p', '还没有历史版本'));
  for (const j of jobs) {
    const row = element('div', '', 'row'),
      sel = element('input');
    sel.type = 'checkbox';
    sel.setAttribute('aria-label', '选择版本 ' + j.title);
    sel.onchange = () => (sel.checked ? chosen.add(j.id) : chosen.delete(j.id));
    const body = element('div', j.title);
    body.append(element('small', new Date(j.stamp).toLocaleString() + ' · ' + states[j.state]));
    row.append(
      sel,
      body,
      action('查看', () => {
        $('modal').close();
        watch(j.id);
      }),
    );
    if (['done', 'review', 'partial'].includes(j.state)) row.append(action('回滚', () => restore(j.id)));
    $('content').append(row);
  }
};
library();
await loadBrands();
refresh();
void makeThumbs();
window.addEventListener('storagefailure', (e) => {
  clearTimeout(poll);
  $('summary').textContent = e.detail;
  notify(e.detail);
});
wake();
const historyList = await request('jobs');
const last =
  historyList.jobs.find((j) => ['queued', 'running', 'paused'].includes(j.state))?.id ||
  historyList.active ||
  historyList.jobs[0]?.id;
if (last) await watch(last);
