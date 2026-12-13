import { check, text, templates } from './catalog.js';
export function fieldsOf(data = {}) {
  check(data && typeof data === 'object', '商品信息无效');
  const features = data.features || [];
  check(Array.isArray(features) && features.length <= 5, '最多 5 个卖点');
  const language = data.language || 'zh';
  check(['zh', 'en'].includes(language), '仅支持中文或英文');
  return {
    language,
    category: text(data.category, 18) || '通用',
    name: text(data.name),
    title: text(data.title),
    subtitle: text(data.subtitle),
    params: text(data.params, 160),
    color: text(data.color, 32),
    price: text(data.price, 24),
    features: features.map((v) => text(v, 28)).filter(Boolean),
  };
}
export function templateOf(id) {
  const t = templates.find((item) => item.id === id);
  check(t, '请选择有效模板');
  return t;
}
