// Boot: load the player's SWF (once), build the database and start the UI.
import { readSwf } from './swf.js';
import { saveAssets, loadAssets, clearAssets } from './store.js';
import { buildDb } from './tables.js';
import { Atlas } from './sprites.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';

const root = document.getElementById('app');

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
      <p class="small">Tip for iPhone: download the SWF in Safari, then choose it from Files.</p>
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
