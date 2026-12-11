// E2E headless con viewport de iPhone y táctil. Uso: npm run e2e (construye antes con npm run build).
// Usa el Edge/Chrome ya instalado (playwright-core, sin descargar navegadores). Capturas en e2e-out/ (ignorado por git).
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium, devices } from 'playwright-core';

const ROOT = join(process.cwd(), 'dist', 'clothes-management', 'browser');
const OUT = join(process.cwd(), 'e2e-out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
if (!existsSync(ROOT)) throw new Error('Falta dist/: ejecuta npm run build antes.');
mkdirSync(OUT, { recursive: true });

const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^([/\\])+/, '') || 'index.html';
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = `http://127.0.0.1:${server.address().port}/`;

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'OK  ' : 'FALLA'} ${name}${detail ? ' — ' + detail : ''}`); };

const channel = existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe') ? 'msedge' : 'chrome';
const browser = await chromium.launch({ channel, headless: true });
const iphone = devices['iPhone 14'];

for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ ...iphone, colorScheme: scheme, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));

  await page.goto(URL_);
  await page.waitForSelector('nav a');
  check(`[${scheme}] 4 pestañas inferiores`, (await page.locator('nav a').count()) === 4);
  check(`[${scheme}] tema aplicado`, (await page.locator('html').getAttribute('data-theme')) === scheme);

  // Alta de prenda táctil
  await page.locator('a.cat').first().tap();
  await page.locator('a.cat').first().tap();
  await page.locator('a.fab').tap();
  await page.waitForSelector('label.f select');
  const pick = async (label) => {
    const sel = page.locator(`label.f:has-text("${label}") select`).first();
    const opts = await sel.locator('option').evaluateAll((os) => os.map((o) => o.value).filter((v) => v && !v.includes('null')));
    if (opts.length) await sel.selectOption(opts[0]);
  };
  await pick('Tipo'); await pick('Color principal'); await pick('Estado');
  // Foto obligatoria: PNG de 1×1 por el selector de ficheros del navegador.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /Elegir foto/ }).tap()]);
  await chooser.setFiles({
    name: 'prenda.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'),
  });
  await page.waitForSelector('app-photo img');
  await page.screenshot({ path: join(OUT, `ficha-${scheme}.png`) });
  await page.getByRole('button', { name: 'Guardar' }).tap();
  await page.waitForSelector('.banner:has-text("Prenda creada")');
  check(`[${scheme}] alta de prenda`, true);
  const backHref = page.url(); // al guardar se vuelve a la lista del tipo

  // Pestañas: sin desbordes y con captura
  for (const [label, hash] of [['Armario', 'armario'], ['Objetivos', 'objetivos'], ['Estadísticas', 'estadisticas'], ['Ajustes', 'ajustes']]) {
    await page.locator('nav a', { hasText: label }).tap();
    await page.waitForURL(new RegExp(`#/${hash}`));
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`[${scheme}] ${label} sin desborde horizontal`, overflow <= 0, `exceso ${overflow}px`);
    await page.screenshot({ path: join(OUT, `${hash}-${scheme}.png`) });
  }

  // Controles táctiles ≥ 44 px (botones y enlaces visibles de la barra y la pantalla actual)
  await page.locator('nav a', { hasText: 'Armario' }).tap();
  await page.evaluate((h) => { location.hash = h.replace(/^.*#/, ''); }, backHref);
  await page.waitForSelector('a.card');
  await page.waitForTimeout(300);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('button, a, select, input:not([type=checkbox])')]
      .filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('app-photo'))
      .map((e) => { const r = e.getBoundingClientRect(); return { t: e.outerHTML.slice(0, 120), w: r.width, h: r.height }; })
      .filter((x) => x.h < 43.5 || x.w < 43.5));
  check(`[${scheme}] controles ≥ 44 px en Armario`, small.length === 0, JSON.stringify(small));

  // Eliminar definitivamente (abre la ficha desde el armario)
  await page.locator('a.card').first().tap();
  await page.getByRole('button', { name: /Eliminar definitivamente/ }).tap();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar', exact: true }).tap();
  await page.waitForSelector('.banner:has-text("Prenda eliminada")');
  check(`[${scheme}] eliminar prenda`, true);

  // Sin conexión tras la primera carga (service worker)
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('nav a', { timeout: 10000 }).then(
    () => check(`[${scheme}] funciona sin conexión`, true),
    () => check(`[${scheme}] funciona sin conexión`, false),
  );
  check(`[${scheme}] sin avisos de CSP ni errores de página`, problems.length === 0, problems.join(' | '));
  await ctx.close();
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} comprobaciones correctas. Capturas en ${OUT}`);
process.exit(failed.length ? 1 : 0);
