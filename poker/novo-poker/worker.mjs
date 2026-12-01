import { analyze } from './analysis.mjs';
self.onmessage = ({ data }) => {
  try {
    const result = analyze({ ...data, progress: (value) => self.postMessage({ progress: value }) });
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
