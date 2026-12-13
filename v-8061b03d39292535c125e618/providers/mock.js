import { loadImage } from '../images.js';
import { fit } from '../images.js';

export function mock(variant = 'classic') {
  return {
    id: 'mock-' + variant,
    async vision({ photo, reference }) {
      return { shape: photo.w > photo.h ? 'landscape' : 'portrait', tint: reference?.rgb || null };
    },
    async copy({ fields, template }) {
      const { language, name, title, subtitle, price, params, color, features } = fields;
      const en = language === 'en';
      const subject = name || (en ? 'Everyday pick' : '日用好物');
      const phrases = en
        ? [template.en, 'Explore the details', 'Made for daily life']
        : [template.zh, '细节一览', '日常灵感'];
      // Neutral copy prompts, not invented material, health or performance claims.
      const points = {
        杯壶: [
          ['杯身设计', '容量一览', '出行搭配'],
          ['Body design', 'Capacity', 'On the go'],
        ],
        餐厨: [
          ['餐桌搭配', '器型细节', '规格参考'],
          ['Table setting', 'Shape', 'Size guide'],
        ],
        收纳: [
          ['空间规划', '收纳细节', '尺寸参考'],
          ['Space planning', 'Storage', 'Size guide'],
        ],
        清洁: [
          ['清洁场景', '使用细节', '日常护理'],
          ['Cleaning', 'In use', 'Daily care'],
        ],
        通用: [
          ['外观设计', '细节一览', '日常搭配'],
          ['Design', 'Details', 'Daily use'],
        ],
      };
      const category = fields.category === '通用' ? template.category : fields.category;
      const suggestions = (Object.hasOwn(points, category) ? points[category] : points['通用'])[en ? 1 : 0];
      const tags = [color, ...features].filter(Boolean);
      for (const suggestion of suggestions)
        if (tags.length < 3 && !tags.includes(suggestion)) tags.push(suggestion);
      return phrases.map((line, i) => ({
        title: title || [subject, line, subject][i],
        subtitle: subtitle || [line, subject, features[0] || line][i],
        tags,
        params,
        price: price && (/^[0-9.]+$/.test(price) ? '¥' + price : price),
      }));
    },
    async image({ context, bytes, slot }) {
      const source = await loadImage(bytes);
      const box = fit(source.width, source.height, slot);
      context.save();
      context.shadowColor = '#1a242526';
      context.shadowBlur = variant === 'soft' ? 35 : 15;
      context.shadowOffsetY = 10;
      context.drawImage(source, ...box);
      context.restore();
      return { box, mock: true };
    },
  };
}
export default mock();
