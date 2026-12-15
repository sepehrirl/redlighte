test('AI composer morphs into the sent message with reduced-motion support', () => {
  const source = read('app.js');
  const css = read('home-composer.css');
  const html = read('index.html');
  const sw = read('sw.js');
  assert.match(source, /function beginComposerMorph\\(form,text\\)/);
  assert.match(source, /function finishComposerMorph\\(morph,message\\)/);
  assert.match(source, /sendMessage\\(input\\.value,false,form\\)/);
  assert.match(source, /prefers-reduced-motion: reduce/);
  assert.match(css, /\\.send-morph-overlay/);
  assert.match(css, /\\.composer-send-preview/);
  assert.match(html, /home-composer\\.css\\?v=20261215-send-morph-1/);
  assert.match(sw, /redlighte-shell-v18/);
  assert.match(sw, /home-composer\\.css\\?v=20261215-send-morph-1/);
  assert.doesNotThrow(() => new vm.Script(source));
});

