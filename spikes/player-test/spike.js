// tubeguessr Phase 0 player spike — THROWAWAY. See docs/superpowers/plans/2026-12-04-phase-0-player-spike.md
'use strict';

const STATE_NAMES = { '-1': 'UNSTARTED', 0: 'ENDED', 1: 'PLAYING', 2: 'PAUSED', 3: 'BUFFERING', 5: 'CUED' };
const LIMITED_WINDOW_SECONDS = 20;
const END_MARGIN_SECONDS = 3;

const entries = [];
let player = null;
let apiReady = null;
let stopFns = [];
let clipStart = 0;

const $ = (id) => document.getElementById(id);

apiReady = new Promise((resolve) => {
  window.onYouTubeIframeAPIReady = () => { log('api-ready'); resolve(); };
});

function log(event, detail) {
  const ms = Math.round(performance.now());
  entries.push({ ms, event, detail: detail ?? null, iso: new Date().toISOString() });
  const line = `[+${String(ms).padStart(7)}ms] ${event}${detail ? ' ' + JSON.stringify(detail) : ''}\n`;
  const el = $('log');
  el.textContent += line;
  el.scrollTop = el.scrollHeight;
}

function exportLog() {
  const blob = new Blob([JSON.stringify({ userAgent: navigator.userAgent, entries }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `spike-log-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function stopHelpers() {
  stopFns.forEach((fn) => fn());
  stopFns = [];
}

async function createPlayer(videoId, startSeconds, opts) {
  await apiReady;
  stopHelpers();
  if (player) { player.destroy(); player = null; }
  // destroy() removes the iframe; recreate the mount point.
  $('player-wrap').innerHTML = '<div id="player"></div>';

  const t0 = performance.now();
  let sawPlaying = false;
  log('create-player', { videoId, startSeconds, muted: opts.muted });

  return new Promise((resolve) => {
    player = new YT.Player('player', {
      videoId,
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        rel: 0,
        playsinline: 1,
        mute: opts.muted ? 1 : 0,
        start: Math.floor(startSeconds),
      },
      events: {
        onReady: (e) => {
          log('ready', { duration: e.target.getDuration(), muted: e.target.isMuted() });
          resolve(e.target);
        },
        onStateChange: (e) => {
          const name = STATE_NAMES[e.data] ?? String(e.data);
          log(`state:${name}`, { t: round(e.target.getCurrentTime()) });
          if (e.data === YT.PlayerState.PLAYING && !sawPlaying) {
            sawPlaying = true;
            log('load-to-playing', { ms: Math.round(performance.now() - t0), muted: e.target.isMuted() });
          }
        },
        onError: (e) => log('error', { code: e.data }),
        onAutoplayBlocked: () => log('autoplay-blocked'),
      },
    });
  });
}

function startMicroLoop(p, startSeconds, loopSeconds = 1) {
  let seeks = 0;
  const id = setInterval(() => {
    const t = p.getCurrentTime();
    if (t >= startSeconds + loopSeconds || t < startSeconds) {
      p.seekTo(startSeconds, true);
      seeks += 1;
      log('loop-seek', { from: round(t), n: seeks });
    }
  }, 50);
  log('micro-loop-start', { startSeconds, loopSeconds });
  return () => { clearInterval(id); log('micro-loop-stop', { seeks }); };
}

function bindScrub(p, min, max) {
  const input = $('scrub');
  input.min = String(min);
  input.max = String(max);
  input.value = String(min);
  $('scrub-label').textContent = `${min.toFixed(1)} s`;
  const onInput = () => {
    const v = Math.min(max, Math.max(min, Number(input.value)));
    p.seekTo(v, true);
    $('scrub-label').textContent = `${v.toFixed(1)} s`;
  };
  input.addEventListener('input', onInput);
  log('scrub-bound', { min: round(min), max: round(max) });
  stopFns.push(() => input.removeEventListener('input', onInput));
}

function guardEnd(p, marginSeconds = END_MARGIN_SECONDS) {
  const id = setInterval(() => {
    const d = p.getDuration();
    const t = p.getCurrentTime();
    if (d > 0 && t >= d - marginSeconds) {
      const back = Math.min(clipStart, Math.max(0, d - marginSeconds - 10));
      p.seekTo(back, true);
      log('end-guard', { at: round(t), duration: round(d), seekTo: round(back) });
    }
  }, 250);
  return () => clearInterval(id);
}

async function load() {
  const videoId = $('video-id').value.trim();
  clipStart = Number($('start').value) || 0;
  const mode = $('mode').value;
  const muted = $('muted').checked;
  const p = await createPlayer(videoId, clipStart, { muted });

  stopFns.push(guardEnd(p));
  $('scrub-row').style.display = mode.endsWith('scrub') ? 'flex' : 'none';

  if (mode === 'micro-loop') {
    stopFns.push(startMicroLoop(p, clipStart, Number($('loop-seconds').value) || 1));
  } else if (mode === 'limited-scrub') {
    bindScrub(p, clipStart, clipStart + LIMITED_WINDOW_SECONDS);
  } else if (mode === 'free-scrub') {
    bindScrub(p, 0, Math.max(0, p.getDuration() - END_MARGIN_SECONDS));
  }
}

function delayedLoad(seconds, muted) {
  $('muted').checked = muted;
  log('delayed-load-scheduled', { seconds, muted });
  setTimeout(load, seconds * 1000);
}

function round(n) { return Math.round(n * 100) / 100; }

document.addEventListener('visibilitychange', () => log('visibility', { state: document.visibilityState }));

$('load').addEventListener('click', load);
$('load-delayed').addEventListener('click', () => delayedLoad(10, $('muted').checked));
$('pause-leak').addEventListener('click', () => { if (player) { log('pause-leak-test'); player.pauseVideo(); } });
$('export').addEventListener('click', exportLog);
$('clear').addEventListener('click', () => { entries.length = 0; $('log').textContent = ''; });
