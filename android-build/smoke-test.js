// Loads the offline build in Chrome, saves a pony, reloads, and checks it is still there.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const root = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
	let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
	if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
		if (path.extname(file)) { console.log('404', req.url); res.writeHead(404); return res.end(); }
		file = path.join(root, 'index.html');
	}
	let body = fs.readFileSync(file);
	if (file.endsWith('index.html')) body = body.toString().replace('https://localhost/', 'http://localhost:8123/');
	res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
	res.end(body);
}).listen(8123, async () => {
	const browser = await chromium.launch({ channel: 'chrome' });
	const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
	page.on('console', m => m.type() === 'error' && console.log('console:', m.text()));
	page.on('pageerror', e => console.log('pageerror:', e.message));
	try {
		await page.goto('http://localhost:8123/');
		await page.waitForSelector('character-select', { timeout: 30000 });
		console.log('OK app boots');
		await page.evaluate(() => { history.pushState({}, '', '/character'); dispatchEvent(new PopStateEvent('popstate')); });
		await page.waitForSelector('character input[type="text"]', { timeout: 30000 });
		console.log('OK creator opens');
		const input = page.locator('character input[type="text"]').first();
		await input.fill('Smoketest');
		await page.locator('character button', { hasText: 'Save' }).first().click();
		await page.waitForFunction(() => (localStorage.getItem('ptc-ponies') || '').includes('Smoketest'), null, { timeout: 15000 });
		console.log('OK pony saves');
		await page.goto('http://localhost:8123/');
		await page.waitForSelector('character-select', { timeout: 30000 });
		await page.waitForTimeout(3000);
		const shown = await page.evaluate(() => document.body.innerHTML.includes('Smoketest') || [...document.querySelectorAll('input')].some(i => i.value.includes('Smoketest')));
		if (!shown) throw new Error('pony not shown after reload');
		console.log('OK pony survives a restart');
		process.exit(0);
	} catch (e) {
		console.log('FAILED:', e.message);
		console.log((await page.content()).slice(0, 4000));
		process.exit(1);
	}
});
