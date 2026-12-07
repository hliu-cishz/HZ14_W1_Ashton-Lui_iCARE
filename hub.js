import {mountAurora} from './aurora.js';
const landing = document.querySelector('#landing');
const session = document.querySelector('#session');
const complete = document.querySelector('#complete');
const duration = document.querySelector('#duration');
const start = document.querySelector('#start');
const countdown = document.querySelector('#countdown');
const pause = document.querySelector('#pause');
const mute = document.querySelector('#mute');
const aurora = mountAurora(document.querySelector('.aurora'));
const promptTitle = document.querySelector('#prompt-title');
const promptDetail = document.querySelector('#prompt-detail');
const initialContent = JSON.parse(document.querySelector('#published-content').textContent);
const sceneImages = [...document.images].map(img => {
  const original = img.dataset.original || img.getAttribute('src');
  img.dataset.original = original;
  return [img,original];
});
let content = initialContent;
let locale = /(?:^|;\s*)icare-language=zh(?:;|$)/.test(document.cookie) ? 'zh' : 'en';
let lastPrompt = -1;

function applyContent(draft) {
  content = draft;
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  for (const el of document.querySelectorAll('[data-en][data-zh]')) {
    el.textContent = draft.text?.[el.dataset.edit]?.[locale] ?? el.dataset[locale];
    styleText(el, el.dataset.edit);
  }
  for (const [img, original] of sceneImages) {
    const key = original.replace(/^\//, '');
    img.src = draft.images?.[key] || original;
    window.applyImageFrame(img, draft.imageFrames?.[key]);
  }
  lastPrompt = -1;
}

function styleText(el, key) {
  const format = content.format?.[key] || {};
  for (const [name, value] of Object.entries({
    leading:format['leading_' + locale] ?? format.leading, align:format.align, weight:format.weight, color:format.color,
    size:format.size ? format.size + 'rem' : '', style:format.italic === undefined ? '' : format.italic ? 'italic' : 'normal'
  })) el.style.setProperty('--editor-' + name, value ?? '');
}

applyContent(initialContent);

let remaining = 0;
let sessionLength = 0;
let deadline;
let frame;
let muted = false;
let sound;

function startSound() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const context = new Audio();
  const master = context.createGain();
  master.gain.value = muted ? 0 : .54;
  const room = context.createConvolver();
  const impulse = context.createBuffer(2, context.sampleRate * 2, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = impulse.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3 * .16;
  }
  room.buffer = impulse;
  const wet = context.createGain();
  wet.gain.value = .19;
  wet.connect(room).connect(master);
  master.connect(context.destination);
  const notes = [48, 67, 64, 72, 45, 69, 64, 71, 41, 65, 60, 67, 43, 67, 62, 64];
  const intervals = [1.2,.95,1.18,1.9];
  let noteIndex = 0;
  let next = context.currentTime + .04;
  function schedule() {
    if (context.state !== 'running') return;
    if (next < context.currentTime - .5) next = context.currentTime + .04;
    while (next < context.currentTime + .22) {
      const frequency = 440 * 2 ** ((notes[noteIndex] - 69) / 12);
      const velocity = noteIndex % 4 === 0 ? .185 : .145;
      for (const [partial, level, decay] of [[1,1,3.2],[2,.32,1.65],[3,.14,.85],[4,.06,.38]]) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.frequency.value = frequency * partial * (1 + .0007 * partial * partial);
        envelope.gain.setValueAtTime(.0001, next);
        envelope.gain.exponentialRampToValueAtTime(velocity * level, next + .022);
        envelope.gain.exponentialRampToValueAtTime(.0001, next + decay);
        oscillator.connect(envelope).connect(master);
        envelope.connect(wet);
        oscillator.start(next);
        oscillator.stop(next + decay + .05);
      }
      next += intervals[noteIndex % 4];
      noteIndex = (noteIndex + 1) % notes.length;
    }
  }
  const timer = setInterval(schedule, 90);
  context.resume().then(schedule).catch(() => {});
  return {
    pause: () => context.suspend().catch(() => {}),
    resume: () => context.resume().catch(() => {}),
    mute: value => master.gain.setTargetAtTime(value ? 0 : .54, context.currentTime, .08),
    stop: () => {
      clearInterval(timer);
      if (context.state === 'running') {
        master.gain.setTargetAtTime(.0001, context.currentTime, .045);
        setTimeout(() => context.close().catch(() => {}), 190);
      } else context.close().catch(() => {});
    }
  };
}

function show(view) {
  for (const panel of [landing, session, complete]) panel.hidden = panel !== view;
  document.body.classList.toggle('is-session', view === session);
  document.body.classList.toggle('is-complete', view === complete);
}

function draw() {
  const seconds = Math.ceil(remaining / 1000);
  const label = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  if (countdown.textContent !== label) countdown.textContent = label;
  const elapsed = sessionLength - remaining;
  aurora?.(elapsed);
  const prompt = Math.floor(elapsed / 18000) % 4;
  if (prompt === lastPrompt) return;
  lastPrompt = prompt;
  for (const [el, part] of [[promptTitle,'title'],[promptDetail,'detail']]) {
    const key = 'hub-prompt-' + prompt + '-' + part;
    el.dataset.edit = key;
    el.textContent = content.text?.[key]?.[locale] ?? initialContent.hubPrompts?.[key]?.[locale] ?? '';
    styleText(el, key);
  }
  const copy = promptTitle.parentElement;
  copy.classList.remove('is-new');
  requestAnimationFrame(() => copy.classList.add('is-new'));
}

function stopClock() {
  cancelAnimationFrame(frame);
  deadline = undefined;
}

function finish(view) {
  stopClock();
  sound?.stop();
  sound = undefined;
  show(view);
  if (view === landing) start.focus();
  else complete.querySelector('h1').focus();
}

function tick() {
  if (deadline === undefined) return;
  remaining = Math.max(0, deadline - performance.now());
  draw();
  if (remaining === 0) finish(complete);
  else frame = requestAnimationFrame(tick);
}

function begin(seconds) {
  duration.close();
  remaining = sessionLength = seconds * 1000;
  setPaused(false);
  show(session);
  try { sound = startSound(); } catch { sound = undefined; }
  deadline = performance.now() + remaining;
  tick();
  pause.focus();
}

function setPaused(paused) {
  pause.dataset.paused = String(paused);
  pause.setAttribute('aria-label', locale === 'zh' ? (paused ? '继续' : '暂停') : (paused ? 'Resume' : 'Pause'));
  document.body.classList.toggle('is-paused', paused);
}
const editorView = new URLSearchParams(location.search);
if (document.documentElement.hasAttribute('data-visual-editor') && parent !== window) {
  if (editorView.get('view') === 'complete') show(complete);
  if (editorView.get('view') === 'session') {
    remaining = sessionLength = 30000;
    show(session);
    setPaused(true);
    draw();
  }
}

start.addEventListener('click', () => duration.showModal());
document.querySelector('#cancel').addEventListener('click', () => duration.close());
duration.querySelectorAll('[data-seconds]').forEach(button =>
  button.addEventListener('click', () => begin(Number(button.dataset.seconds))));
pause.addEventListener('click', () => {
  if (deadline !== undefined) {
    remaining = Math.max(0, deadline - performance.now());
    if (remaining === 0) return finish(complete);
    stopClock();
    draw();
    sound?.pause();
    setPaused(true);
  } else {
    deadline = performance.now() + remaining;
    setPaused(false);
    sound?.resume();
    tick();
  }
});
mute.addEventListener('click', () => {
  muted = !muted;
  mute.setAttribute('aria-pressed', String(muted));
  mute.setAttribute('aria-label', locale === 'zh' ? (muted ? '取消静音' : '静音') : (muted ? 'Unmute audio' : 'Mute audio'));
  sound?.mute(muted);
});
document.querySelector('#back-to-hub').addEventListener('click', () => finish(landing));
document.querySelector('#reset').addEventListener('click', () => finish(complete));
document.addEventListener('DOMContentLoaded', () => window.initStarBorder(document.querySelector('.shop-link'), window.shopStars));
window.addEventListener('pagehide', () => {
  if (!session.hidden) finish(landing);
});
