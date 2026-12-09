// Builds the game two ways:
//   index.html + app.js  the page GitHub Pages serves (versioned so phones never run stale code)
//   dist/opencq2.html     one self-contained file
// dev.html loads the unbundled sources directly for development.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const out = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false, target: ['safari15', 'chrome100'] });
const js = out.outputFiles[0].text;
const css = readFileSync('style.css', 'utf8');
const tpl = readFileSync('dev.html', 'utf8');
const SRC_TAG = '<script type="module" src="src/main.js"></script>';
const CSS_TAG = '<link rel="stylesheet" href="style.css">';

const v = createHash('sha1').update(js).update(css).digest('hex').slice(0, 10);
writeFileSync('app.js', js);
writeFileSync('index.html', tpl.replace(CSS_TAG, `<link rel="stylesheet" href="style.css?v=${v}">`).replace(SRC_TAG, `<script src="app.js?v=${v}"></script>`));
console.log('wrote index.html + app.js, version', v);

const single = tpl.replace(CSS_TAG, `<style>\n${css}\n</style>`).replace(SRC_TAG, `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/opencq2.html', single);
console.log('wrote dist/opencq2.html', single.length, 'bytes');
