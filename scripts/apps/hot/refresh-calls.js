// The calls React Refresh needs, read from the source without a parser. The
// playground and the hot reload server add them after a file's own code.
const declaration =
  /^(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
const hook = /(?<![\w$])(?:([A-Za-z_$][\w$]*)\.)?(use[A-Z]\w*)\s*(?:<[^>()]*>)?\(/g;
const builtIn = new Set(
  'useActionState useCallback useContext useDebugValue useDeferredValue useEffect useEffectEvent useId useImperativeHandle useInsertionEffect useLayoutEffect useMemo useOptimistic useReducer useRef useState useSyncExternalStore useTransition'.split(
    ' ',
  ),
);

// The text up to the bracket that closes the one before `from`.
function argument(source, from) {
  let depth = 1,
    i = from;
  for (; i < source.length && depth; i++) {
    if ('([{'.includes(source[i])) depth++;
    else if (')]}'.includes(source[i])) depth--;
  }
  return source.slice(from, i - 1);
}

// Each top-level component or hook with the hooks it calls. A component whose
// hooks changed has to start again, because React matches hooks by their order.
// It also starts again when the first value of its state changes.
export function components(source) {
  const found = [...source.matchAll(declaration)];
  return found
    .map((match, i) => {
      const text = source.slice(match.index, found[i + 1]?.index);
      const calls = [...text.matchAll(hook)].filter(
        // Not the declaration of the hook itself.
        (call) => !/function\s*$/.test(text.slice(0, call.index)),
      );
      return {
        name: match[1],
        hooks: calls
          .map((call) => {
            const start = call.index + call[0].length;
            return /^use(?:State|Reducer)$/.test(call[2]) ? `${call[2]}(${argument(text, start)})` : call[2];
          })
          .join('\n'),
        custom: [...new Set(calls.filter((c) => !c[1] && !builtIn.has(c[2])).map((c) => c[2]))],
      };
    })
    .filter(({ name }) => /^(?:[A-Z]|use[A-Z])/.test(name));
}

export const refreshCalls = (source) =>
  components(source)
    .map(({ name, hooks, custom }) => {
      const list = custom.map((hook) => `typeof ${hook}==="function"&&${hook}`).join(',');
      return `typeof ${name}!=="undefined"&&$refresh(${name},${JSON.stringify(name)},${JSON.stringify(hooks)},()=>[${list}].filter(Boolean));`;
    })
    .join('');
