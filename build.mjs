// Сборка продающего лендинга Alterna Timur: node build.mjs
// Берёт gh/content.tr.json и пишет gh/index.html. Разметка блоков в gh/assets/app.js, стиль в gh/assets/style.css.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('./gh/', import.meta.url));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function page({ content, page, base, title }) {
  const json = JSON.stringify(content).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(content.meta.description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:image" content="${base}assets/img/bg-hero.webp">
<link rel="preload" href="${base}assets/fonts/stellas-tall.woff" as="font" type="font/woff" crossorigin>
<link rel="preload" href="${base}assets/img/bg-hero.webp" as="image">
<link rel="icon" href="${base}assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}assets/style.css">
<script>window.PAGE = "${page}"; window.BASE = "${base}"; window.CONTENT = ${json};</script>
<script src="${base}assets/app.js" defer></script>
</head>
<body>
<div id="app"></div>
<noscript><p style="padding:40px;text-align:center">Для этой страницы нужен JavaScript.</p></noscript>
</body>
</html>
`;
}

const content = JSON.parse(readFileSync(root + 'content.tr.json', 'utf8'));
writeFileSync(root + 'index.html', page({ content, page: 'main', base: '', title: content.meta.title }));
console.log('built: gh/index.html (Alterna Timur, турецкий)');
