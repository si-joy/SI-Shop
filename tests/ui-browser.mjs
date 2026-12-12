
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const edge = process.env.SI_SHOP_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const profile = mkdtempSync(join(tmpdir(), 'si-shop-browser-'));
const buildDir = join(profile, 'dist');
process.env.VITE_API_URL = ' ';
await build({ build: { outDir: buildDir, emptyOutDir: false } });
const dist = pathToFileURL(buildDir + '/');

const fixture = { id: 1, name: 'Test lamp', slug: 'test-lamp', price: 900, regular_price: 1100, stock: 8, image_url: '/products/rose-diamond-lamp.jpg', description: '<p>Warm <strong>accent light</strong>.</p>', is_featured: true, is_active: true };
const order = { id: 1, status: 'pending', customer_name: 'Fixture Customer', phone: '01000000000', address: 'Fixture address', total: 900, subtotal: 900, created_at: '2026-12-11T12:00:00Z' };
const customer = { id: 1, name: 'Fixture customer', phone: '01000000000' };
const person = { id: 1, name: 'Fixture person', type: 'borrowed', balance: 0 };
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png' };
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path.startsWith('/api/')) {
    const session = request.headers.cookie?.includes('test-admin=1');
    const body = path === '/api/admin/me'
      ? { success: Boolean(session), admin: session ? { email: 'fixture@example.invalid' } : undefined }
      : path === '/api/admin/chatbot' ? { success: true, training: { faqs: [] } }
      : path === '/api/store/account/me'
        ? { success: request.headers.cookie?.includes('test-customer=1'), account: customer }
        : path === '/api/store/account/orders'
          ? { success: true, orders: [{ ...order, id: 'fixture-order', items: [{ name: fixture.name, quantity: 1, image: fixture.image_url }] }] }
          : path.endsWith('/products')
        ? { success: true, products: [fixture] }
        : { success: true, order, person, products: [], orders: [order], customers: [], suppliers: [], purchases: [], expenses: [], people: [person], entries: [], items: [], movements: [], settings: {} };
    response.writeHead(request.method === 'GET' ? 200 : 405, { 'Content-Type': 'application/json' });
    return response.end(JSON.stringify(body));
  }
  const asset = new URL('.' + path, dist);
  const extension = path.split('.').at(-1);
  const file = mime[extension] ? asset : new URL('index.html', dist);
  if (!existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': mime[extension] || mime.html });
  response.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = spawn(edge, [
  '--headless=new', '--disable-gpu', '--disable-background-networking',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { stdio: 'ignore' });

let ws;
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await delay(100);
  const [port] = readFileSync(portFile, 'utf8').split('\n');
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const page = targets.find(target => target.type === 'page' && target.url === 'about:blank');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  const exceptions = [];
  ws.addEventListener('message', event => {
    const result = JSON.parse(event.data);
    if (result.method === 'Runtime.exceptionThrown') exceptions.push(result.params.exceptionDetails.exception?.description || result.params.exceptionDetails.text);
    pending.get(result.id)?.(result);
    pending.delete(result.id);
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, message => message.error ? reject(message.error) : resolve(message.result));
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const waitFor = async expression => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return;
      await delay(25);
    }
    throw Error('Timed out: ' + expression + ' ' + JSON.stringify(await evaluate('({href:location.href, text:document.body?.innerText.slice(0,250), scripts:[...document.scripts].map(s=>s.src)})')) + ' ' + JSON.stringify(exceptions));
  };
  const visit = async path => {
    await call('Page.navigate', { url: base + path });
    await waitFor('document.readyState !== "loading" && !!document.querySelector("#root > *")');
    await delay(100);
  };
  await call('Runtime.enable');
  await call('Page.enable');
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await visit('/shop');
  await waitFor('!!document.querySelector(".sc-card")');
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');
  await evaluate('document.querySelector(".si-theme-toggle").click()');
  assert.equal(await evaluate('localStorage.getItem("si-shop-theme")'), 'light');
  await visit('/shop');
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'light');
  await evaluate('document.querySelector(".si-theme-toggle").click()');
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');
  await evaluate('document.querySelector("#navbar-cart").focus(); document.querySelector("#navbar-cart").click()');
  await waitFor('!!document.querySelector("dialog:modal")');
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await waitFor('!document.querySelector("dialog")');
  assert.equal(await evaluate('document.activeElement.id'), 'navbar-cart');
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".si-mobile-menu")).display'), 'none');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  const border = await evaluate('getComputedStyle(document.querySelector(".sc-card")).borderTopColor');
  assert.equal(border, 'rgb(51, 65, 85)');
  await evaluate('[...document.querySelectorAll("header button")].find(button => button.ariaLabel === "Open menu").click()');
  await waitFor('!!document.querySelector("#store-navigation-mobile")');
  await evaluate('document.querySelector("[aria-controls=store-navigation-mobile]").focus()');
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await waitFor('!document.querySelector("#store-navigation-mobile")');
  await evaluate('[...document.querySelectorAll(".sc-card button")].find(button => button.offsetWidth).click()');

  const widths = [320, 375, 390, 425, 768, 1024, 1280, 1440, 1920];
  const storefront = ['/unknown-ui-test', '/', '/shop', '/shop?q=lamp', '/product/test-lamp', '/products/test-lamp', '/checkout', '/about', '/account', '/order/1/invoice', '/admin/login'];
  const admin = ['', '/products', '/products/new', '/products/1/edit', '/orders', '/orders/new', '/orders/1', '/orders/1/invoice', '/customers', '/inventory', '/purchases', '/suppliers', '/expenses', '/reports', '/loans', '/loans/1', '/settings', '/chatbot', '/cards'].map(path => '/admin' + path);
  let checks = 0;
  const overflow = [];
  for (const [routes, signedIn] of [[storefront, false], [admin, true]]) {
    if (signedIn) await evaluate('document.cookie = "test-admin=1; path=/"');
    for (const path of routes) {
      await visit(path);
      if (signedIn) assert.equal(await evaluate('location.pathname'), path);
      for (const theme of ['light', 'dark']) {
        await evaluate('document.documentElement.dataset.theme = ' + JSON.stringify(theme));
        if (['/admin/products/new', '/admin/products/1/edit', '/account'].includes(path)) {
          const panelSelector = path === "/account" ? "form" : "form section";
          await waitFor(`!!document.querySelector(${JSON.stringify(panelSelector + " input")})`);
          await waitFor(`(() => {
            const panel = document.querySelector(${JSON.stringify(panelSelector)});
            const sample = document.createElement("span");
            sample.style.color = "var(--surface)";
            panel.append(sample);
            const matches = getComputedStyle(panel).backgroundColor === getComputedStyle(sample).color;
            const label = panel.querySelector("label");
            const luminance = color => {
              const rgb = color.match(/[0-9.]+/g).slice(0, 3).map(Number).map(n => n / 255)
                .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
              return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
            };
            const bg = luminance(getComputedStyle(panel).backgroundColor);
            const fg = luminance(getComputedStyle(label).color);
            const readable = (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) >= 4.5;
            sample.remove();
            return matches && readable;
          })()`);
        }
        for (const width of widths) {
          await call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
          await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
          const scroll = await evaluate('document.documentElement.scrollWidth - innerWidth');
          if (scroll > 1) {
            const offenders = await evaluate('[...document.querySelectorAll("#root *")].map(el => [el.tagName, el.classList.value, Math.round(el.getBoundingClientRect().right)]).filter(entry => entry[2] > innerWidth + 1).sort((a,b) => b[2] - a[2]).slice(0,4)');
            overflow.push({ path, theme, width, scroll, offenders });
          }
          checks++;
        }
        if (['/', '/shop', '/admin', '/admin/products/new'].includes(path)) {
          for (const width of [390, 1440]) {
            await call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
            const screenshot = await call('Page.captureScreenshot', { format: 'png' });
            const name = path.replaceAll('/', '-') + '-' + theme + '-' + width + '.png';
            writeFileSync(join(profile, name), Buffer.from(screenshot.data, 'base64'));
          }
        }
      }
    }
  }
  await evaluate('document.cookie = "test-customer=1; path=/"');
  await visit('/account');
  await waitFor('document.querySelector("h1")?.textContent === "My Orders" && document.body.innerText.includes("Test lamp")');

  await visit('/admin/suppliers');
  await waitFor('Array.from(document.querySelectorAll("main button")).some(button => button.textContent.includes("Add Supplier"))');
  await evaluate('[...document.querySelectorAll("main button")].find(button => button.textContent.includes("Add Supplier")).click()');
  await waitFor('!!document.querySelector("dialog:modal")');
  assert.equal(await evaluate('document.querySelector("dialog").contains(document.activeElement)'), true);
  await evaluate('document.querySelector("dialog button").click()');
  await waitFor('!document.querySelector("dialog")');

  console.log(JSON.stringify({ checks, overflow, exceptions, screenshots: profile }, null, 2));
  assert.equal(exceptions.length, 0);
  assert.equal(overflow.length, 0);
} finally {
  ws?.close();
  browser.kill();
  server.close();
}
