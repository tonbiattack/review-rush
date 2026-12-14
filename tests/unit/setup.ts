import { afterEach } from 'vitest';

// jsdom に無い API を最小限だけ補う（アプリは実ブラウザで動かす前提）。
if (typeof crypto.randomUUID !== 'function') {
  Object.defineProperty(crypto, 'randomUUID', {
    value: () =>
      'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      }) as `${string}-${string}-${string}-${string}-${string}`,
    configurable: true,
  });
}

afterEach(() => {
  localStorage.clear();
});
