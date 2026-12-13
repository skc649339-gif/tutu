import { get, put, transact, scope } from './db.js';
import { templates, sizes, fonts, check, text } from './catalog.js';
import { fieldsOf, templateOf } from './fields.js';
import { normalize } from './images.js';
import { sample } from './sample.js';
import { render } from './render.js';
import { provider, byId } from './provider.js';

const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const demo = sample();
const demoPhoto = demo.then(normalize);
export async function upload(file) {
  const { meta, bytes } = await normalize(file);
  const id = uuid();
  await put('photos', id, { meta, bytes });
  return { id, ...meta };
}
async function photo(id) {
  const p = await get('photos', id);
  check(p, '找不到本机素材');
  return p;
}
async function prepare(input) {
  const template = templateOf(input.templateId),
    fields = fieldsOf(input.fields);
  const brand = input.brandId
    ? ((await get('prefs', 'brands')) || []).find((b) => b.id === input.brandId)
    : null;
  check(!input.brandId || brand, '品牌已更新，请刷新');
  const style = input.style || 0;
  const copy = (await provider.copy({ template, fields }))[style];
  return {
    template,
    fields,
    brand,
    style,
    copy,
    referenceId: input.referenceId || null,
    mode: input.mode,
    provider: provider.id,
  };
}
async function compose(config, photoId, size) {
  const { brand, referenceId } = config;
  const product = photoId ? await photo(photoId) : await demoPhoto;
  const reference = referenceId ? await photo(referenceId) : null;
  const logo = brand?.logoId ? (await photo(brand.logoId)).bytes : null;
  return render({
    ...config,
    provider: byId(config.provider),
    photo: product,
    reference,
    brand: brand && { ...brand, logo },
    size,
  });
}
async function submit(input) {
  const config = await prepare(input);
  check(input.photos.length > 0 && input.photos.length <= 100, '请上传 1 至 100 张商品图');
  const seen = new Set(),
    items = [];
  for (const id of input.photos) {
    const { meta } = await photo(id);
    check(input.mode !== 'detail' || !seen.has(meta.hash), '详情页每屏需要不同的照片，请移除重复图');
    seen.add(meta.hash);
    items.push({ photo: id, name: meta.name, status: 'queued', attempts: 0, elapsed: 0, results: [] });
  }
  const job = {
    id: uuid(),
    stamp: now(),
    state: 'queued',
    config,
    items,
    progress: 0,
    summary: { total: items.length, done: 0, review: 0, failed: 0 },
  };
  await put('jobs', job.id, job);
  wake();
  return job;
}
function summarize(job) {
  const { items } = job;
  const count = (s) => items.filter((i) => i.status === s).length;
  const done = count('done'),
    review = count('review'),
    failed = count('failed'),
    total = items.length;
  job.summary = { done, review, failed, total };
  job.progress = Math.floor((100 * (done + review + failed)) / total);
  if (job.progress === 100)
    job.state = failed === total ? 'failed' : failed ? 'partial' : review ? 'review' : 'done';
}
const runnable = (j) => j.state === 'queued' || j.state === 'running';
const history = async () => (await get('jobs', null)).sort((a, b) => b.stamp.localeCompare(a.stamp));

// Hold a browser lock for just one item. An interrupted render has no persisted result.
// Re-read pause state at commit and write the two files and status together.
async function step() {
  const next = (await history()).reverse().find(runnable);
  if (!next) return false;
  const token = uuid();
  const job = await transact('jobs', next.id, (j) => {
    if (!runnable(j)) return j;
    const item = j.items.find((i) => ['queued', 'running'].includes(i.status));
    Object.assign(item, { status: 'running', start: now(), token });
    j.state = 'running';
    return j;
  });
  const n = job.items.findIndex((i) => i.token === token);
  if (n < 0) return true;
  const start = performance.now(),
    renders = [];
  let status = 'done',
    reason = '';
  try {
    check(byId(job.config.provider), '请使用原合成提供方');
    for (const size of sizes) renders.push(await compose(job.config, job.items[n].photo, size));
    const issues = [...new Set(renders.flatMap((r) => r.details.quality.issues))];
    if (issues.length) {
      status = 'review';
      reason = issues.join(' · ');
    }
  } catch (e) {
    status = 'failed';
    reason = e.message || '合成失败';
    renders.length = 0;
  }
  await transact(
    'jobs',
    job.id,
    (current, tx) => {
      const item = current.items[n];
      if (item.token !== token) return current;
      delete item.token;
      item.attempts++;
      item.elapsed += Math.max(1, Math.round(performance.now() - start));
      item.reason = reason;
      item.status = status !== 'done' && item.attempts === 1 ? 'queued' : status;
      if (item.status !== 'queued')
        item.results = renders.map(({ png, details }) => {
          const key = [job.id, n, details.id].join('/');
          tx.objectStore('outputs').put(png, key);
          return { ...details, key };
        });
      summarize(current);
      if (current.progress === 100 && current.state !== 'failed')
        tx.objectStore('prefs').put(job.id, 'active');
      return current;
    },
    ['outputs', 'prefs'],
  );
  return true;
}
let busy = false,
  again = false;
export async function wake() {
  again = true;
  if (busy) return;
  busy = true;
  try {
    while (again) {
      again = false;
      const worked = navigator.locks ? await navigator.locks.request('tutu:' + scope, step) : await step();
      if (worked) {
        again = true;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }
  } catch (e) {
    window.dispatchEvent(new CustomEvent('storagefailure', { detail: e.message }));
  } finally {
    busy = false;
  }
}
addEventListener('pageshow', () => wake());
addEventListener('visibilitychange', () => {
  if (!document.hidden) wake();
});
// Local commands only. No HTTP transport or credentials.
export async function request(route, input, method) {
  const [kind, id, action] = route.split('/');
  if (kind === 'sample') return demo;
  if (kind === 'templates') {
    if (id)
      return transact('prefs', 'favorites', (f = []) =>
        f.includes(id) ? f.filter((v) => v !== id) : [...f, id],
      );
    return {
      templates,
      sizes,
      fonts,
      provider: provider.id,
      favorites: (await get('prefs', 'favorites')) || [],
    };
  }
  if (kind === 'preview')
    return (
      await compose(await prepare(input), input.photoId, sizes.find((s) => s.id === input.size) || sizes[0])
    ).png;
  if (kind === 'copy')
    return provider.copy({ template: templateOf(input.templateId), fields: fieldsOf(input.fields) });
  if (kind === 'brands') {
    if (!method) return (await get('prefs', 'brands')) || [];
    const key = id || uuid();
    const result = await transact('prefs', 'brands', (list = []) => {
      const rest = list.filter((b) => b.id !== id);
      if (method === 'DELETE') return rest;
      const name = text(input.name, 24);
      check(
        name.trim() && /^#[a-f0-9]{6}$/i.test(input.color) && fonts.includes(input.font),
        '请核对品牌名、颜色与字体',
      );
      return [...rest, { ...input, name, id: key }];
    });
    return result.find((b) => b.id === key);
  }
  if (kind === 'generate' || kind === 'batch') return submit(input);
  if (kind === 'jobs') {
    if (!id)
      return {
        jobs: (await history()).map((j) => ({
          id: j.id,
          stamp: j.stamp,
          state: j.state,
          title: j.config.copy.title,
        })),
        active: await get('prefs', 'active'),
      };
    if (action === 'restore') await put('prefs', 'active', id);
    if (action === 'pause' || action === 'resume') {
      const job = await transact('jobs', id, (j) => {
        if (j.progress < 100) j.state = action === 'pause' ? 'paused' : 'queued';
        return j;
      });
      if (action === 'resume') wake();
      return job;
    }
    return get('jobs', id);
  }
  throw Error('未知本机操作');
}
