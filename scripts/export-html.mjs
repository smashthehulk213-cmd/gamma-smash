import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import * as esbuild from 'esbuild';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const publicDir = path.join(rootDir, 'public');
const assetsDir = path.join(distDir, 'assets');

console.log('Building Vite bundle...');
execSync('npx vite build', { stdio: 'inherit', cwd: rootDir });

const files = fs.readdirSync(assetsDir);
const jsFile = files.find((f) => f.endsWith('.js'));
const cssFile = files.find((f) => f.endsWith('.css'));

if (!jsFile || !cssFile) {
  throw new Error('Could not find built JS or CSS bundle in dist/assets');
}

let jsContent = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');
const cssContent = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');

// Inline local reference PNGs as data URIs so the HTML file works standalone anywhere
const inlineAssets = [
  '/assets/aistudio/Screenshot_2026-12-02_004658_ca037478.png',
  '/assets/aistudio/Screenshot_2026-12-02_014901_eb4d57e0.png',
];

for (const relPath of inlineAssets) {
  const fullPath = path.join(publicDir, relPath.replace(/^\//, ''));
  if (fs.existsSync(fullPath)) {
    const b64 = fs.readFileSync(fullPath).toString('base64');
    const dataUri = `data:image/png;base64,${b64}`;
    jsContent = jsContent.split(relPath).join(dataUri);
  }
}

// Convert ESM bundle to standalone IIFE so it runs both on GitHub Pages and local file://
const iifeResult = esbuild.transformSync(jsContent, {
  format: 'iife',
  target: 'es2020',
  minify: true,
  define: {
    'import.meta.env': '{}',
  },
});

const safeJs = iifeResult.code.replace(/<\/script>/gi, '<\\/script>');
const safeCss = cssContent.replace(/<\/style>/gi, '<\\/style>');

const standaloneHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>Hulk: Gamma Run</title>
    <meta name="description" content="A 3D endless runner game where Hulk sprints down a city avenue, jumps over obstacles, and slides left and right across traffic lanes." />
    <meta property="og:title" content="Hulk: Gamma Run" />
    <meta property="og:description" content="A 3D endless runner game where Hulk sprints down a city avenue, jumps over obstacles, and slides left and right across traffic lanes." />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&family=JetBrains+Mono:wght@600;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
    <style>${safeCss}</style>
  </head>
  <body class="bg-[#090d0b] text-zinc-100 antialiased selection:bg-emerald-500/30">
    <div id="root"></div>
    <script>${safeJs}</script>
  </body>
</html>
`;

const publicOut = path.join(publicDir, 'hulk-gamma-run.html');
const distOut = path.join(distDir, 'hulk-gamma-run.html');

fs.writeFileSync(publicOut, standaloneHtml, 'utf8');
fs.writeFileSync(distOut, standaloneHtml, 'utf8');

const sizeKb = (Buffer.byteLength(standaloneHtml, 'utf8') / 1024).toFixed(1);
console.log(`Generated standalone HTML: ${publicOut} (${sizeKb} KB)`);
