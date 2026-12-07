import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { appendTranscript, isSupportedAudioMime } from '../voice-input-core.mjs';

const read = file => fs.readFileSync(file, 'utf8');

test('voice transcription appends to existing text without replacing it', () => {
  assert.equal(appendTranscript('متن قبلی', 'متن جدید'), 'متن قبلی متن جدید');
});

test('voice transcription does not add a duplicate separator after whitespace', () => {
  assert.equal(appendTranscript('existing text  ', 'spoken words'), 'existing text  spoken words');
});

test('voice transcription preserves an empty composer as the exact transcript', () => {
  assert.equal(appendTranscript('', 'سلام ردلایت'), 'سلام ردلایت');
});

test('voice transcription ignores empty or whitespace-only transcripts', () => {
  assert.equal(appendTranscript('existing text', '   '), 'existing text');
});

test('voice recorder accepts supported browser audio container types only', () => {
  for (const mime of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/wav', 'audio/mpeg']) {
    assert.equal(isSupportedAudioMime(mime), true, mime);
  }
  for (const mime of ['text/plain', 'application/json', 'video/webm', '']) {
    assert.equal(isSupportedAudioMime(mime), false, mime);
  }
});

test('English and Persian AI pages expose voice controls in both composers', () => {
  for (const file of ['index.html', 'fa/index.html']) {
    const html = read(file);
    assert.equal((html.match(/data-voice-input/g) || []).length, 2, file + ' must expose both voice buttons');
    assert.match(html, /voice-input\.css/);
    assert.match(html, /voice-input\.js/);
  }
});

test('voice transcription API is routed separately from the chat endpoint', () => {
  const worker = read('worker/index-core.js');
  assert.match(worker, /url\.pathname===['"]\/api\/speech\/transcribe['"]/);
  assert.match(worker, /handleSpeechTranscription\(request,env\)/);
  assert.match(worker, /readSession\(request,env\)/);
  assert.match(worker, /@cf\/openai\/whisper-large-v3-turbo/);
});

test('voice input never submits the composer automatically', () => {
  const source = read('voice-input.js');
  assert.doesNotMatch(source, /requestSubmit\s*\(/);
  assert.doesNotMatch(source, /\.submit\s*\(/);
});

test('voice button styling follows the account accent and matches the send control size', () => {
  const css = read('voice-input.css');
  assert.match(css, /background:var\(--red\)/);
  assert.match(css, /width:43px;height:43px;flex:0 0 43px/);
  assert.match(css, /border-radius:15px/);
  assert.doesNotMatch(css, /#(?:ff3045|ff2b3d|e11d48)/i);
});

test('voice recording uses press-and-hold with release and cancellation handling', () => {
  const source = read('voice-input.js');
  assert.match(source, /getUserMedia/);
  assert.match(source, /new MediaRecorder/);
  assert.match(source, /setPointerCapture/);
  assert.match(source, /addEventListener\('pointerup'/);
  assert.match(source, /addEventListener\('pointercancel'/);
  assert.match(source, /MAX_RECORDING_MS = 60_000/);
});

test('speech upload uses the authenticated transcription endpoint and does not persist audio', () => {
  const source = read('voice-input.js');
  const worker = read('worker/index-core.js');
  const start = worker.indexOf('async function handleSpeechTranscription');
  const end = worker.indexOf('async function handleChat', start);
  const handler = worker.slice(start, end);
  assert.match(source, /fetch\('\/api\/speech\/transcribe'/);
  assert.match(source, /credentials: 'include'/);
  assert.match(handler, /readSession\(request,env\)/);
  assert.match(handler, /MAX_SPEECH_BYTES/);
  assert.match(handler, /RATE_LIMITED/);
  assert.match(handler, /env\.AI\.run\(SPEECH_MODEL/);
  assert.match(handler, /task:'transcribe'/);
  assert.doesNotMatch(handler, /githubWrite|githubDelete|\.put\(/);
  assert.doesNotMatch(handler, /language:/);
});

test('unsupported audio types receive a dedicated user-facing message', () => {
  const source = read('voice-input.js');
  assert.match(source, /AUDIO_TYPE_UNSUPPORTED/);
});

test('voice input adds an accessible five-bar visualizer to each voice button', () => {
  const source = read('voice-input.js');
  assert.match(source, /className = 'voice-visualizer'/);
  assert.match(source, /setAttribute\('aria-hidden', 'true'\)/);
  assert.match(source, /index < 5/);
  assert.match(source, /button\.append\(visualizer\)/);
});

test('voice button has distinct recording and transcription animations with reduced-motion support', () => {
  const css = read('voice-input.css');
  assert.match(css, /data-state="recording"/);
  assert.match(css, /data-state="processing"/);
  assert.match(css, /rl-voice-wave/);
  assert.match(css, /rl-voice-spin/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test('voice input browser module parses as JavaScript', () => {
  const source = read('voice-input.js').replace(/^import[^;]+;\s*/, '');
  assert.doesNotThrow(() => new vm.Script(source));
});

test('recording time limit finalizes the recording without a pointer-release race', () => {
  const source = read('voice-input.js');
  const timer = source.match(/durationTimer = setTimeout\(\(\) => \{([\s\S]*?)\}, MAX_RECORDING_MS\)/)?.[1] || '';
  assert.match(timer, /pointerId = null/);
  assert.match(timer, /updateState\('processing'\)/);
  assert.match(timer, /recorder\.stop\(\)/);
  assert.match(timer, /copy\.limit/);
});
