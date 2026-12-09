// Boot: load the player's SWF (once), build the database and start the UI.
import { readSwf } from './swf.js';
import { saveAssets, loadAssets, clearAssets } from './store.js';
import { buildDb } from './tables.js';
import { Atlas } from './sprites.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';

const root = document.getElementById('app');

// Keep the game inside what is actually on screen. If the page got zoomed in
// (a double tap or pinch), snap the zoom back and fit to the visible area.
function fitToScreen() {
  const vv = window.visualViewport;
  if (!vv) return;
  if (vv.scale > 1.01) {
    const meta = document.querySelector('meta[name=viewport]');
    if (meta) {
      const c = meta.getAttribute('content');
      meta.setAttribute('content', c.replace(/maximum-scale=[^,]*/, 'maximum-scale=1.0001'));
      setTimeout(() => meta.setAttribute('content', c), 50);
    }
  }
  root.style.left = vv.offsetLeft + 'px';
  root.style.top = vv.offsetTop + 'px';
  root.style.width = vv.width + 'px';
  root.style.height = vv.height + 'px';
  root.style.right = 'auto';
  root.style.bottom = 'auto';
  window.dispatchEvent(new Event('resize'));
}
if (window.visualViewport) {
  let busy = false;
  const go = () => {
    if (busy) return;
    busy = true;
    requestAnimationFrame(() => {
      busy = false;
      fitToScreen();
    });
  };
  window.visualViewport.addEventListener('resize', go);
  window.visualViewport.addEventListener('scroll', go);
  fitToScreen();
}
// no double-tap or pinch zoom on the game itself
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

function loaderScreen(error) {
  root.innerHTML = `
    <div class="overlay"><div class="panel title">
      <h1>OpenCQ2</h1>
      <p class="sub">An open engine for Cardinal Quest II</p>
      <p>This engine does not include any of the original game. To play, pick your own copy of the
      Cardinal Quest 2 Flash file (<code>.swf</code>). The art and data are read from it on this device and
      never leave it.</p>
      ${error ? `<p class="error">${error}</p>` : ''}
      <label class="big filebtn">Choose SWF file<input type="file" id="swfpick" hidden></label>
      <p class="small">Don't have it? Kongregate offers the game's Flash file as a download on its
      "Games for Your Site" page: <a href="https://external.kongregate-games.com/gamez/0017/9258/live/embeddable_179258.swf" target="_blank" rel="noopener">embeddable_179258.swf</a>.</p>
      <p class="small">On iPhone: tap the link, download it in Safari, then choose it from Files.</p>
    </div></div>`;
  document.getElementById('swfpick').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    root.querySelector('.panel').innerHTML = '<h2>Reading your SWF…</h2>';
    try {
      const pack = await readSwf(await f.arrayBuffer());
      try {
        await saveAssets(pack);
      } catch (e) {
        console.warn('could not cache assets; you will need to pick the SWF again next time', e);
      }
      await start(pack);
    } catch (err) {
      console.error(err);
      loaderScreen(String(err.message || err));
    }
  });
}

async function start(pack) {
  const db = buildDb(pack.texts);
  const atlas = new Atlas();
  await atlas.load(pack.images || {});
  const audio = new Audio(pack.sounds || {});
  const ui = new UI(root, db, atlas, {
    audio,
    onResetAssets: async () => {
      await clearAssets();
      loaderScreen();
    },
  });
  window.__opencq2 = ui;
  ui.showTitle();
}

(async () => {
  const pack = await loadAssets();
  if (pack && pack.texts && pack.v === 2) {
    try {
      await start(pack);
      return;
    } catch (e) {
      console.error(e);
      loaderScreen('The saved game data could not be loaded. Please choose the SWF again.');
      return;
    }
  }
  loaderScreen();
})();
