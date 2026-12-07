// Проверка продающего лендинга Alterna Timur.
// Сервер: cd gh && python3 -m http.server 4717 --bind 127.0.0.1
// Запуск: node qa/landing.mjs   (скриншоты в qa/, отчёт в qa/landing_result.txt)
import { chromium } from '/Users/shyngysnarseyit/Downloads/alterna/pdf-guides/node_modules/playwright/index.mjs';
import { writeFileSync, readFileSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// Chrome повторяет картинку на высоте больше ~16 000 px, поэтому длинная страница снимается кусками и склеивается
async function fullShot(page, path) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const w = page.viewportSize().width, parts = [];
  for (let y = 0, i = 0; y < h; y += 6000, i++) {
    const p = path.replace('.png', `_part${i}.png`);
    await page.screenshot({ path: p, fullPage: true, clip: { x: 0, y, width: w, height: Math.min(6000, h - y) } });
    parts.push(p);
  }
  execFileSync('python3', ['-I', '-c', `import sys\nfrom PIL import Image\nims=[Image.open(p) for p in sys.argv[2:]]\nc=Image.new('RGB',(ims[0].width,sum(i.height for i in ims)),'white')\ny=0\nfor i in ims:\n  c.paste(i,(0,y)); y+=i.height\nc.save(sys.argv[1])`, path, ...parts]);
  parts.forEach(p => unlinkSync(p));
}
import { fileURLToPath } from 'node:url';

const QA = fileURLToPath(new URL('./', import.meta.url));
const GH = fileURLToPath(new URL('../gh/', import.meta.url));
const URL0 = process.env.URL || 'http://127.0.0.1:4717/';
const BUY = 'https://app.lava.top/products/2cdbb9f8-e65b-443e-8d2c-4fea4c121e41';
const WA = 'https://wa.me/message/RCHLEOGGLZ5OC1';
const out = [];
let fail = 0;
const ok = (cond, msg) => { out.push((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) fail++; };

const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });

async function scrollAll(page) {
  await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += 300) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
    await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 8000); })));
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1500);
}

for (const w of [390, 834, 1440]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('requestfailed', r => errors.push('requestfailed ' + r.url()));
  await page.goto(URL0 + '?utm_source=ig&utm_campaign=test', { waitUntil: 'networkidle' });
  await scrollAll(page);
  const r = await page.evaluate(() => {
    const imgs = [...document.images].filter(i => !i.closest('[hidden]'));   // скрытые отзывы грузятся после “Показать ещё”, проверяются ниже
    const bad = imgs.filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'));
    const links = [...document.querySelectorAll('a[href*="lava.top"]')].map(a => a.href);
    const buyBtns = [...document.querySelectorAll('[data-ev="click_buy"]')].map(a => a.href);
    const textBtns = [...document.querySelectorAll('a')].filter(a => /купить/i.test(a.textContent)).map(a => a.href);
    // наезды текста за правый край и обрезанные строки
    const over = [...document.querySelectorAll('h1,h2,h3,p,li,a,span,small,b,figcaption,blockquote')].filter(el => {
      if (el.closest('.ribbon, .ring')) return false; const b = el.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 1 || b.left < -1);
    }).map(el => el.className + ': ' + el.textContent.trim().slice(0, 40)).filter(s => !/ribbon|ring|textPath/.test(s));
    return {
      sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, iw: innerWidth,
      imgs: imgs.length, bad, links, buyBtns, textBtns, over: over.slice(0, 10),
      dash: /[\u2014\u00ab\u00bb]/.test(document.body.innerText), deadline: !document.querySelector('.deadline')?.hidden,
      dl: (window.dataLayer || []).map(e => e.event)
    };
  });
  ok(r.sw === w && r.bw <= w, `${w}: scrollWidth ${r.sw} = ширина ${w} (body ${r.bw})`);
  ok(r.bad.length === 0, `${w}: картинки загрузились ${r.imgs - r.bad.length}/${r.imgs}` + (r.bad.length ? ' плохие: ' + r.bad.join(', ') : ''));
  ok(errors.length === 0, `${w}: ошибок в консоли ${errors.length}` + (errors.length ? ' ' + errors.slice(0, 3).join(' | ') : ''));
  const allBuy = r.links.every(h => h.startsWith(BUY));
  ok(allBuy && r.links.length > 0, `${w}: ссылок lava.top ${r.links.length}, все ведут на Alterna (${BUY.slice(-12)})`);
  ok(r.textBtns.every(h => h.startsWith(BUY)), `${w}: кнопок с текстом “Купить” ${r.textBtns.length}, все на ссылку Alterna`);
  ok(r.buyBtns.every(h => /utm_source=ig/.test(h) && /utm_campaign=test/.test(h) && /utm_content=/.test(h)), `${w}: UTM из адреса переданы в ${r.buyBtns.length} кнопок покупки, у каждой своя utm_content`);
  ok(r.over.length === 0, `${w}: элементов за краем экрана ${r.over.length}` + (r.over.length ? ' ' + r.over.join(' | ') : ''));
  ok(!r.dash, `${w}: в тексте страницы нет длинного тире и ёлочек`);
  ok(r.deadline, `${w}: личный срок у цены показан`);
  ok(r.dl.includes('view_block'), `${w}: события в dataLayer: ${[...new Set(r.dl)].join(', ')}`);
  await fullShot(page, `${QA}landing_${w}_full.png`);
  await page.screenshot({ path: `${QA}landing_${w}_first.png` });
  // клики: FAQ, вкладки оплаты, отзывы, лайтбокс
  const inter = await page.evaluate(async () => {
    const res = {};
    const q = document.querySelectorAll('.qa__q')[0]; q.click(); res.faq = q.getAttribute('aria-expanded');
    const t = document.querySelector('[data-pay="kz"]'); t.click(); res.pay = !document.getElementById('pp-kz').hidden && document.getElementById('pp-ru').hidden;
    const m = document.querySelector('.rv__btn'); if (m) m.click(); res.rv = [...document.querySelectorAll('.rv')].filter(x => !x.hidden).length;
    const rvi = [...document.querySelectorAll('.rv img')]; rvi.forEach(i => i.scrollIntoView());
    await Promise.all(rvi.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 8000); })));
    res.rvLoaded = rvi.filter(i => i.naturalWidth > 0).length;
    document.querySelector('.shot__btn').click(); res.lb = !document.querySelector('.lb').hidden;
    document.querySelector('.lb__x').click(); res.lbClosed = document.querySelector('.lb').hidden;
    const ev = (window.dataLayer || []).map(e => e.event); res.ev = [...new Set(ev)];
    return res;
  });
  ok(inter.faq === 'true' && inter.pay && inter.rv === 10 && inter.rvLoaded === 10 && inter.lb && inter.lbClosed, `${w}: клики FAQ ${inter.faq}, вкладка “Казахстан” ${inter.pay}, отзывов после “Показать ещё” ${inter.rv} (картинки загрузились ${inter.rvLoaded}), лайтбокс открылся и закрылся ${inter.lb && inter.lbClosed}`);
  await ctx.close();
}

// встроенный браузер Instagram (user-agent iPhone + Instagram) и уменьшение движения
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(URL0, { waitUntil: 'networkidle' });
  const r = await page.evaluate(() => ({
    iab: !document.querySelector('.iab').hidden,
    safari: document.querySelector('[data-iab="safari"]').href, chrome: document.querySelector('[data-iab="chrome"]').href,
    hidden: [...document.querySelectorAll('.reveal')].filter(e => getComputedStyle(e).opacity !== '1').length,
    sw: document.documentElement.scrollWidth
  }));
  ok(r.iab && /^x-safari-http/.test(r.safari) && /^googlechromes:\/\//.test(r.chrome), `Instagram iOS: плашка показана, Safari ${r.safari.slice(0, 30)}…, Chrome ${r.chrome.slice(0, 30)}…`);
  ok(r.hidden === 0 && r.sw === 390, `reducedMotion: скрытых блоков ${r.hidden}, scrollWidth ${r.sw}`);
  ok(errors.length === 0, `Instagram + reducedMotion: ошибок ${errors.length}`);
  await page.screenshot({ path: `${QA}landing_390_instagram_first.png` });
  await fullShot(page, `${QA}landing_390_reduce_full.png`);
  await ctx.close();
}
// личный срок 5–15 минут: обратный отсчёт мм:сс, длительность в localStorage, после нуля плашка скрыта; гарантии на странице нет
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  const durs = [];
  for (let i = 0; i < 6; i++) {
    await page.goto(URL0, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.removeItem('alterna_tr_deadline'));
    await page.reload({ waitUntil: 'networkidle' });
    durs.push(await page.evaluate(() => JSON.parse(localStorage.getItem('alterna_tr_deadline')).ms / 60000));
  }
  const inRange = durs.every(m => m >= 5 && m <= 15);
  const t1 = await page.evaluate(() => document.querySelector('.deadline__d').textContent);
  await page.waitForTimeout(2200);
  const t2 = await page.evaluate(() => document.querySelector('.deadline__d').textContent);
  await page.reload({ waitUntil: 'networkidle' });
  const t3 = await page.evaluate(() => document.querySelector('.deadline__d').textContent);
  const sec = t => +t.slice(0, 2) * 60 + +t.slice(3);
  const label = await page.evaluate(() => document.querySelector('.deadline').textContent.trim());
  ok(/^\d\d:\d\d$/.test(t1) && sec(t1) - sec(t2) >= 1 && Math.abs(sec(t3) - sec(t2)) <= 3 && inRange,
    `срок: длительности при новых визитах ${durs.map(m => m.toFixed(1)).join(', ')} мин (все в 5–15 ${inRange}), отсчёт “${label}”, через 2 с ${t2}, после перезагрузки ${t3} (не сбросился)`);
  // почти истёкший срок: через ~2 с плашка тихо скрывается, страница работает
  await page.evaluate(() => localStorage.setItem('alterna_tr_deadline', JSON.stringify({ t0: Date.now() - 5 * 60e3 + 1500, ms: 5 * 60e3 })));
  await page.reload({ waitUntil: 'networkidle' });
  const before = await page.evaluate(() => !document.querySelector('.deadline').hidden);
  await page.waitForTimeout(3000);
  const after = await page.evaluate(() => ({ hidden: document.querySelector('.deadline').hidden, btn: !!document.querySelector('.promise__btn a[href*="lava.top"]'), sw: document.documentElement.scrollWidth }));
  ok(before && after.hidden && after.btn && after.sw === 390, `срок после нуля: плашка была ${before}, скрылась ${after.hidden}, кнопка цены на месте ${after.btn}, scrollWidth ${after.sw}`);
  await page.reload({ waitUntil: 'networkidle' });
  const expired = await page.evaluate(() => document.querySelector('.deadline').hidden);
  const text = await page.evaluate(() => document.body.innerText);
  const g = (text.match(/гарант|возврат|14 дн/gi) || []);
  ok(expired && errors.length === 0, `срок истёк, после перезагрузки плашка скрыта ${expired}, ошибок ${errors.length}`);
  ok(g.length === 0, `на странице нет слов про гарантию и возврат: найдено ${g.length}`);
  await ctx.close();
}
await browser.close();

// файлы: тире и ёлочки, ссылки, вес картинок
const files = ['index.html', 'content.tr.json', 'assets/app.js', 'assets/style.css'];
const bad = files.filter(f => /[\u2014\u00ab\u00bb]/.test(readFileSync(GH + f, 'utf8')));
ok(bad.length === 0, `поиск длинного тире и ёлочек по собранным файлам: ${bad.length} файлов` + (bad.length ? ' ' + bad.join(', ') : ''));
const lava = [...new Set((readFileSync(GH + 'index.html', 'utf8').match(/https:\/\/app\.lava\.top[^"\\ ]*/g) || []))];
ok(lava.length === 1 && lava[0] === BUY, `в index.html одна ссылка lava.top: ${lava.join(', ')}`);
ok(readFileSync(GH + 'index.html', 'utf8').includes(WA), 'WhatsApp из шаблона и сайта Тимура на месте');
const imgs = readdirSync(GH + 'assets/img').map(f => [f, statSync(GH + 'assets/img/' + f).size]);
const big = imgs.filter(([, s]) => s > 250 * 1024);
ok(imgs.every(([f]) => f.endsWith('.webp')) && big.length === 0, `картинок ${imgs.length}, все webp, тяжелее 250 КБ: ${big.length}, самая большая ${Math.max(...imgs.map(i => i[1])) / 1024 | 0} КБ`);

const txt = out.join('\n') + `\n\nИтого: ${fail ? fail + ' ошибок' : 'все проверки прошли'}\n`;
writeFileSync(QA + 'landing_result.txt', txt);
console.log(txt);
