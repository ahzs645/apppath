// Turns a React Native file into a script the preview can run, with the calls
// React Refresh needs to keep state between edits.
import { transform } from 'sucrase';

const declaration =
  /^(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
const hook = /\b(?:React\.)?use[A-Z]\w*\s*(?:<[^>()]*>)?\([^)]*\)/g;

// Each top-level component with the hooks it calls. A component whose hooks
// changed has to start again, because React matches hooks by their order.
export function components(source) {
  const found = [...source.matchAll(declaration)];
  return found
    .map((match, i) => ({
      name: match[1],
      hooks: (source.slice(match.index, found[i + 1]?.index).match(hook) || []).join('\n'),
    }))
    .filter(({ name }) => /^[A-Z]/.test(name));
}

export function compile(source) {
  const { code } = transform(source, {
    transforms: ['typescript', 'jsx', 'imports'],
    jsxRuntime: 'automatic',
    production: true,
    filePath: 'App.tsx',
  });
  const refresh = components(source)
    .map(
      ({ name, hooks }) =>
        `typeof ${name}!=="undefined"&&$refresh(${name},${JSON.stringify(name)},${JSON.stringify(hooks)});`,
    )
    .join('');
  return code + '\n;' + refresh;
}
