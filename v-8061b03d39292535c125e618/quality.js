export function inspect({ template, fields, copy, box, layout, small }) {
  const issues = [];
  const body = [fields.name, copy.title, copy.subtitle, copy.price, copy.params, ...copy.tags].join(' ');
  const rules = [
    [/\bcanbe\b/i, 'can be'],
    [/\bfrienaly\b/i, 'friendly'],
    [/\baeeept\b/i, 'accept'],
    [/\brecieve\b/i, 'receive'],
    [/\bquailty\b/i, 'quality'],
  ];
  for (const [pattern, fix] of rules) {
    const found = pattern.exec(body);
    if (found) issues.push('拼写建议 ' + found[0] + ' → ' + fix);
  }
  const terms = body
    .normalize('NFKC')
    .replace(/\s/g, '')
    .match(/最|第一|国家级|绝对|全网最低|包治百病|根治|特效药|无副作用|永久有效/g);
  if (terms) issues.push('极限词或违禁词 ' + [...new Set(terms)].join('、'));
  if (/\b(best|guaranteed cure|number one)\b/i.test(body)) issues.push('英文极限词或医疗承诺');
  if (template.category !== '通用' && fields.category !== '通用' && template.category !== fields.category)
    issues.push('模板类目与商品不匹配');
  const [x, y, w, h] = box;
  if (y < layout.title[1] + layout.title[3]) issues.push('商品进入标题区');
  if (
    y < layout.tags[1] + layout.tags[3] ||
    y + h > layout.bar[1] + 0.1 ||
    x < 0 ||
    x + w > layout.width + 0.1
  )
    issues.push('商品越过安全区');
  if (small) issues.push('文字过密，请缩短文案或参数');
  return { score: Math.max(0, 100 - 25 * issues.length), issues };
}
