// The deployment path partitions independent installations on one origin.
export const scope = new URL('../', import.meta.url).pathname;
export const db = await new Promise((resolve, reject) => {
  const open = indexedDB.open('tutu:' + scope, 1);
  open.onupgradeneeded = () => {
    for (const name of ['photos', 'prefs', 'jobs', 'outputs']) open.result.createObjectStore(name);
  };
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
// All edits run synchronously in the read callback. Publish only on transaction completion.
export function transact(table, key, change, extra = []) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([table, ...extra], change ? 'readwrite' : 'readonly');
    const store = tx.objectStore(table);
    const read = key === null ? store.getAll() : store.get(key);
    let result, problem;
    read.onsuccess = () => {
      try {
        result = change ? change(read.result, tx) : read.result;
        if (change) store.put(result, key);
      } catch (error) {
        problem = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () =>
      reject(
        problem ||
          Error(
            tx.error?.name === 'QuotaExceededError'
              ? '本机存储不足，请释放空间后刷新'
              : '本机保存失败，请刷新后重试',
          ),
      );
  });
}
export const get = (table, key) => transact(table, key);
export const put = (table, key, value) => transact(table, key, () => value);
