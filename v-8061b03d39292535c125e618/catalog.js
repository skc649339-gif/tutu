import { templates, sizes } from './catalog-data.js';
export { templates, sizes };
export const fonts = ['无衬线', '宋体', '等宽'];
export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function text(value, max = 80) {
  if (value == null) return '';
  check(
    typeof value === 'string' && Array.from(value).length <= max && !/[\x00-\x1f]/.test(value),
    '请填写不超过 ' + max + ' 字的单行文字',
  );
  return value;
}
export function validateCatalog() {
  for (const group of [templates, sizes]) {
    check(group.length && new Set(group.map((t) => t.id)).size === group.length, '清单为空或编号重复');
    for (const item of group) check(/^[a-z0-9-]+$/.test(item.id), '清单编号无效');
  }
  for (const t of templates) {
    for (const key of ['title', 'tags', 'product', 'bar']) {
      const [x, y, w, h] = t[key];
      check(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1 && y + h <= 1, '模板越界');
    }
    check(
      t.title[1] + t.title[3] <= t.tags[1] &&
        t.tags[1] + t.tags[3] < t.product[1] &&
        t.product[1] + t.product[3] < t.bar[1],
      '标题、标签、主体和参数区必须分开',
    );
  }
  for (const s of sizes)
    check(
      [s.width, s.height].every((n) => Number.isInteger(n) && n >= 500 && n <= 4096),
      '尺寸无效',
    );
}
validateCatalog();
