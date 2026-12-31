import assert from 'node:assert/strict';
import test from 'node:test';
import { literal, namedArgs, parseCompose, scan } from '../scripts/apps/compose/parse.js';

test('Compose finds annotated functions, lines, previews and default arguments', () => {
  const source = [
    '// @Composable fun Ignore() {}',
    '/* Broken { /* nested , ) */ still a comment */',
    'fun Ordinary() { Text("not a preview") }',
    'class Samples {',
    ' @Preview(name = "Gallery")',
    ' @androidx.compose.runtime.Composable private fun Gallery() = Tile("River")',
    '}',
    '@Composable',
    'internal fun RowScope.Tile(name: String, palette: Map<String, Int> = mapOf("Light" to 3), action: () -> Unit = {},) {',
    ' Text(text = name)',
    '}',
  ].join('\n');
  const [preview, tile, ...rest] = parseCompose(source);
  assert.deepEqual(rest, []);
  assert.deepEqual(preview, {
    name: 'Gallery',
    line: 6,
    preview: true,
    params: [],
    body: [{ name: 'Tile', line: 6, args: ['"River"'], body: [] }],
  });
  assert.equal(tile.name, 'Tile');
  assert.equal(tile.line, 9);
  assert.deepEqual(tile.params, ['name', 'palette', 'action']);
  assert.deepEqual(tile.defaults, { palette: 'mapOf("Light" to 3)', action: '{}' });
  assert.deepEqual(tile.body, [{ name: 'Text', line: 10, args: ['text = name'], body: [] }]);
});

test('Compose keeps callbacks and expressions inert and reads the layout children', () => {
  const source = [
    '@Composable fun Demo() {',
    ' var count by remember { mutableIntStateOf(0) }; val title: String = "Taps"',
    ' Column(',
    '  Modifier.padding(16.dp).clickable { set(1, 2) },',
    '  horizontalAlignment = Alignment.CenterHorizontally,',
    ' ) {',
    '   Button( // ) misleading comment',
    '     onClick = { doThing(")", "→"); count++ },',
    '     enabled = count < 8,',
    '   ) { Text("$title ($count)") }',
    '   Spacer(Modifier.height(4.dp)); Card(content = { Text("More") })',
    ' }',
    '}',
  ].join('\n');
  const [
    {
      body: [count, title, column],
    },
  ] = parseCompose(source);
  assert.deepEqual(count.args, ['count', 'remember { mutableIntStateOf(0) }']);
  assert.equal(count.name, 'var');
  assert.deepEqual(title.args, ['title', '"Taps"']);
  assert.equal(title.name, 'val');
  assert.deepEqual(column.args, [
    'Modifier.padding(16.dp).clickable { set(1, 2) }',
    'horizontalAlignment = Alignment.CenterHorizontally',
  ]);
  const [button, spacer, card] = column.body;
  assert.equal(button.line, 7);
  assert.deepEqual(namedArgs(button.args), {
    positional: [],
    named: { onClick: '{ doThing(")", "→"); count++ }', enabled: 'count < 8' },
  });
  assert.deepEqual(button.body, [{ name: 'Text', args: ['"$title ($count)"'], line: 10, body: [] }]);
  assert.equal(spacer.name, 'Spacer');
  assert.equal(card.body[0].args[0], '"More"');
});

test('Compose tracks the active path for each branch and repeated item', () => {
  const [fn] = parseCompose(
    '@Composable fun Tasks(){ LazyColumn { ' +
      'if (loading) item { Loading() } else if (empty) { item { Button({}) { Text("Add") } } } else {' +
      'items(tasks.take(3), key = { it.id }) { task -> Text(task.name) }; ' +
      'listOf("x", "y").forEach { label -> Text(label) } } } }',
  );
  const [a, b, c, d] = fn.body[0].body;
  assert.equal(a.condition, 'loading');
  assert.equal(b.condition, '!(loading) && (empty)');
  assert.equal(c.condition, '!(loading) && !(empty)');
  assert.equal(c.lambda, 'task');
  assert.equal(c.body[0].args[0], 'task.name');
  assert.deepEqual(c.args, ['tasks.take(3)', 'key = { it.id }']);
  assert.equal(d.lambda, 'label');
  assert.equal(d.name, 'forEach');
  assert.deepEqual(d.args, ['listOf("x", "y")']);
});

test('Compose string literals decode Kotlin escapes and reject expressions', () => {
  assert.equal(literal('""'), '');
  assert.equal(literal('"One\\n\\t\\"Two\\"\\u0021"'), 'One\n\t"Two"!');
  assert.equal(literal('"\\$balance"'), '$balance');
  assert.equal(literal('"""$35\n1\\2"""'), '$35\n1\\2');
  for (const value of [
    undefined,
    '',
    '"quoted" + tail',
    '"$a"',
    '"""$a"""',
    'value',
    '"a\\z"',
    '"${value}"',
  ]) {
    assert.equal(literal(value), undefined);
  }
  const original = 'Text("value=${if (flag) "}" else foo(",")} !")';
  const [, group] = scan(original);
  assert.equal(group.items.length, 1);
  assert.equal(original.slice(group.start, group.end), original.slice(4));
  assert.equal(group.text, '(');
});

test('Compose splits modifiers, nested values and comparisons without treating == as assignment', () => {
  const args = namedArgs('true == false, "a, b", x = f(a, { x, y -> y }), y = 2.dp,');
  assert.deepEqual(args, {
    positional: ['true == false', '"a, b"'],
    named: { x: 'f(a, { x, y -> y })', y: '2.dp' },
  });
  assert.deepEqual(namedArgs('enabled=i<5, onClick={ i++ }').named, { enabled: 'i<5', onClick: '{ i++ }' });
  const { named } = namedArgs('__proto__ = value');
  assert(Object.hasOwn(named, '__proto__'));
  assert.equal(named.__proto__, 'value');
});

test('Compose carries a file constant into a screen unless the parameter or local hides it', () => {
  const [counter, argument, local] = parseCompose(
    [
      'private const val Label: String = "New title"',
      '@Composable fun Counter() = Text(Label)',
      '@Composable fun Argument(Label: String) = Text(Label)',
      '@Composable fun Local() { val Label = "A"; Text(Label) }',
    ].join('\n'),
  );
  assert.deepEqual(
    counter.body.map((n) => n.name),
    ['val', 'Text'],
  );
  assert.deepEqual(counter.body[0].args, ['Label', '"New title"']);
  assert.deepEqual(
    argument.body.map((n) => n.name),
    ['Text'],
  );
  assert.deepEqual(local.body[0].args, ['Label', '"A"']);
});

test('Compose diagnostics name the file and source line during incomplete saves', () => {
  for (const bad of [
    'Text("unfinished)',
    '/*',
    'Text([)]',
    'Row(,x)',
    'Text(text=)',
    'if () Text("x")',
    'if (ready)',
    'var n =',
  ]) {
    assert.throws(
      () => parseCompose('@Composable fun Broken() {\n  ' + bad + '\n}', 'Broken.kt'),
      (error) => error instanceof SyntaxError && error.line === 2 && /Broken.kt:2/.test(error.message),
      bad,
    );
  }
  assert.throws(() => parseCompose('@Composable fun Broken() {'), /Missing }/);
  assert.throws(() => parseCompose('@Composable fun Broken(name:) {}'), /parameter name and type/);
  assert.throws(() => parseCompose('@Composable fun Broken() ='), /Expected an expression/);
  assert.throws(() => parseCompose('('.repeat(101)), /Too many nested groups/);
});

test('Compose reads a simple activity and the layout slots of a scaffold', () => {
  const [entry] = parseCompose(
    [
      'class Host { fun onCreate() { setContent {',
      '  Scaffold(topBar = { TopAppBar(title = { Text("Inbox") },',
      '    actions = { IconButton(onClick = { erase() }) { Icon(icon) } }) },',
      '    bottomBar = { Text("Footer") }) { padding ->',
      '      Text("A message")',
      '    }',
      '} } }',
    ].join('\n'),
    'Host.kt',
  );
  assert.equal(entry.name, 'Host');
  const [bar, label, footer] = entry.body[0].body;
  assert.equal(bar.name, 'TopAppBar');
  assert.deepEqual(
    bar.body.map((node) => node.name),
    ['Text', 'IconButton'],
  );
  assert.equal(bar.body[0].args[0], '"Inbox"');
  assert.equal(bar.body[1].body[0].name, 'Icon');
  assert.equal(label.args[0], '"A message"');
  assert.equal(footer.args[0], '"Footer"');
});

test('Compose reads when branches with and without a subject, including nested conditions', () => {
  const [entry] = parseCompose(
    '@Composable fun Inbox() { when (tab) {' +
      ' "a", "b" -> { if (on) Text("A") } "c" -> Text("C") else -> Text("More") };' +
      ' when { empty -> Text("Empty"); else -> Text("Full") } }',
  );
  const [first, second, third, empty, full] = entry.body;
  assert.match(first.condition, /\(tab\) == \("a"\).*\|\|.*"b".*&&.*on/);
  assert.match(second.condition, /^!.*&&.*"c"/);
  assert.match(third.condition, /^!.*&& !/);
  assert.equal(empty.condition, '(empty)');
  assert.equal(full.condition, '!(empty)');
});
