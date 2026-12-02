import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => fs.readFileSync(file, 'utf8');

test('AI home script parses and has no escaped source newline', () => {
  const source = read('app.js');
  assert.doesNotMatch(source, /\\nfunction add\(/);
  assert.doesNotThrow(() => new vm.Script(source));
});

test('Articles longform enhancement parses with quoted Persian keys', () => {
  const source = read('articles/longform.js');
  assert.doesNotMatch(source, /intro=\{هوش مصنوعی:/);
  assert.doesNotMatch(source, /extra=\{هوش مصنوعی:/);
  assert.doesNotThrow(() => new vm.Script(source));
});

test('Messenger script parses and has resilient avatar loading', () => {
  const source = read('messenger/app.js');
  assert.match(source, /assets\/avatars\/.*20261203-4/);
  assert.match(source, /addEventListener\('error'/);
  assert.doesNotThrow(() => new vm.Script(source));
});

test('Messenger accent selection stays inside its glass dialog', () => {
  const html = read('messenger/index.html');
  const source = read('messenger/app.js');
  assert.doesNotMatch(html, /type=["']color["']/i);
  assert.match(html, /id="messenger-accent-dialog"/);
  assert.match(source, /messenger-accent-dialog.*showModal/s);
  assert.match(source, /dataset\.value/);
});

test('all 26 Messenger avatar SVG assets are present and non-empty', () => {
  const files = fs.readdirSync('assets/avatars').filter(name => /^[A-Z]\.svg$/.test(name)).sort();
  assert.equal(files.length, 26);
  for (const name of files) {
    const svg = read('assets/avatars/' + name);
    assert.match(svg, /<svg\b/);
    assert.match(svg, /<\/svg>/);
  }
});

test('shared Glisse theme does not style generic layout class names', () => {
  const css = read('glisse-theme.css');
  const unsafe = /(?:^|[,(])\s*\.(?:card|panel|row|box|wrap|nav|top|stat|toolbar|item|empty)(?=[\s,):.#\[]|$)/m;
  assert.doesNotMatch(css, unsafe);
  assert.match(css, /@keyframes rl-glass-enter/);
});
