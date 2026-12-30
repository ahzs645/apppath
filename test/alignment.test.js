import assert from 'node:assert/strict';
import test from 'node:test';
import { alignment } from '../scripts/apps/views/alignment.js';
import { componentAt } from '../scripts/apps/views/parts.js';
import { readSwift, readTsx } from '../scripts/apps/views/component-index.js';

const row = (y, x = 16, height = 44) => ({ kind: 'button', name: 'Row ' + y, box: [x, y, 300, height] });

test('What is a little out of line is found, and what is meant to be elsewhere is not', () => {
  const rows = [row(0), row(54), row(108), row(162, 18), row(216, 40)];
  const [found, ...more] = alignment(rows, 402).filter(({ kind }) => kind === 'edge');
  assert.equal(found.item, rows[3]);
  assert.equal(found.text, 'starts at 18 pt. 3 others start at 16.');
  assert.deepEqual(more, []);
  // A centred title only happens to start near the edge.
  assert.deepEqual(alignment([...rows.slice(0, 3), { kind: 'text', box: [103, 300, 196, 20] }], 402), []);
});
test('One gap that differs from the others is found', () => {
  const rows = [row(0), row(54), row(108), row(165), row(219)];
  assert.deepEqual(
    alignment(rows, 402).map(({ item, text }) => [item, text]),
    [[rows[3], 'is 13 pt below the one before it. The others are 10 pt apart.']],
  );
  // A new section is further away on purpose.
  assert.deepEqual(alignment([row(0), row(54), row(108), row(200), row(254)], 402), []);
});
test('The component of a line is the innermost', () => {
  const tsx = `import { View } from 'react-native';
const sizes = { a: 1 };
export function Card({ children }) {
  return (
    <View>
      <Badge />
      {children}
    </View>
  );
}

const Badge = memo(() => (
  <View />
));
`;
  const files = { 'a.tsx': readTsx(tsx).map(([name, from, to]) => [name, from, to, []]) };
  assert.deepEqual(
    files['a.tsx'].map(([name]) => name),
    ['Card', 'Badge'],
  );
  assert.equal(componentAt(files, 'a.tsx:5').name, 'Card');
  assert.equal(componentAt(files, 'newer/a.tsx:13').name, 'Badge');
  assert.equal(componentAt(files, 'a.tsx:2'), undefined);
  const swift = `struct Home: View {
    var body: some View {
        Row(title: "A")
    }
    struct Row: View {
        var body: some View { Text("x") }
    }
}
struct Card: Codable {
}
`;
  const views = { 'a.swift': readSwift(swift).map(([name, from, to]) => [name, from, to, []]) };
  assert.deepEqual(
    views['a.swift'].map(([name]) => name),
    ['Home', 'Row'],
  );
  assert.equal(componentAt(views, 'a.swift:6').name, 'Row');
  assert.equal(componentAt(views, 'a.swift:3').name, 'Home');
});
