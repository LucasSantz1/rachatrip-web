import { minimumTransfers } from './finance.mjs';

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ transfers: minimumTransfers(data) });
  } catch {
    self.postMessage({ error: true });
  }
};
