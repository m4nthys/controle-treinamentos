// O design system muda em um lugar só: estes testes impedem cores soltas fora dos tokens.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(css|tsx?)$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ name: f.replaceAll('\\', '/'), text: readFileSync(join('src', f), 'utf8') }));
const tokens = files.find((f) => f.name === 'design/tokens.css')!.text;

test('cores só existem em design/tokens.css', () => {
  const loose = files
    .filter((f) => f.name !== 'design/tokens.css')
    .flatMap((f) => (f.text.match(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch)a?\(/gi) ?? []).map((c) => `${f.name}: ${c}`));
  expect(loose).toEqual([]);
});

test('toda variável usada existe nos tokens', () => {
  const defined = new Set([...files.map((f) => f.text).join('\n').matchAll(/['"\s;{](--[\w-]+)['"\]]*\s*:/g)].map((m) => m[1]));
  const missing = files.flatMap((f) =>
    [...f.text.matchAll(/var\((--[\w-]+)(?=[,)])/g)].map((m) => m[1]).filter((v) => !defined.has(v)),
  );
  expect([...new Set(missing)]).toEqual([]);
  expect(tokens).toContain('--color-primary');
});
