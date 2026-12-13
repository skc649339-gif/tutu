import classic from './providers/mock.js';
import soft from './providers/soft.js';
export function selectProvider(provider) {
  if (!provider?.id || !['vision', 'copy', 'image'].every((k) => typeof provider[k] === 'function'))
    throw Error('提供方接口不完整');
  return provider;
}
export function byId(id) {
  return [classic, soft].find((p) => p.id === id);
}
export const provider = selectProvider({ mock: classic, soft }['mock']);
