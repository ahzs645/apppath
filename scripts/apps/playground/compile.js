// Turns a React Native file into a script the preview can run, with the calls
// React Refresh needs to keep state between edits.
import { transform } from 'sucrase';
import { refreshCalls } from '../hot/refresh-calls.js';

export { components } from '../hot/refresh-calls.js';

export function compile(source) {
  const { code } = transform(source, {
    transforms: ['typescript', 'jsx', 'imports'],
    jsxRuntime: 'automatic',
    production: true,
    filePath: 'App.tsx',
  });
  return code + '\n;' + refreshCalls(source);
}
