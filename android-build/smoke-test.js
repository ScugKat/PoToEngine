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
	const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
	const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
	let firstWorkerError = '';
	page.on('console', m => {
		if (m.type() === 'error') console.log('console:', m.text());
		if (!firstWorkerError && /local server/.test(m.text())) firstWorkerError = m.text();
	});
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
		try {
		await page.locator('play-box button', { hasText: 'Play' }).first().click({ timeout: 20000 });
		await page.waitForSelector('#app-game:not([hidden])', { timeout: 60000 });
		console.log('OK joined the world');
		await page.waitForTimeout(8000);
		const where = () => page.evaluate(() => new Promise((resolve, reject) => {
			const w = window.__ptcWorker;
			const on = e => { if (e.data.t === 'debug') { w.removeEventListener('message', on); resolve(e.data); } };
			w.addEventListener('message', on);
			w.postMessage({ t: 'debug' });
			setTimeout(() => reject(new Error('server did not answer')), 5000);
		}));
		const before = await where();
		console.log('spawned at', JSON.stringify(before));
		let after = before;
		for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
			await page.keyboard.down(key);
			await page.waitForTimeout(2500);
			await page.keyboard.up(key);
			await page.waitForTimeout(700);
			after = await where();
			console.log('after', key, JSON.stringify(after));
			if (Math.abs(after.x - before.x) + Math.abs(after.y - before.y) > 0.3) break;
		}
		if (Math.abs(after.x - before.x) + Math.abs(after.y - before.y) <= 0.3) throw new Error('pony did not move');
		console.log('OK pony walks');
		fs.writeFileSync(path.join(root, '..', 'world-ok'), '1');
		try {
			const ask = (msg) => page.evaluate((m) => new Promise((resolve, reject) => {
				const w = window.__ptcWorker;
				const on = e => { if (e.data.t === 'debug') { w.removeEventListener('message', on); resolve(e.data); } };
				w.addEventListener('message', on);
				w.postMessage(m);
				w.postMessage({ t: 'debug' });
				setTimeout(() => reject(new Error('server did not answer')), 5000);
			}), msg);
			let d = await ask({ t: 'goto', id: 'custom' });
			await page.waitForTimeout(1500);
			d = await ask({ t: 'debug' });
			console.log('map stage: in', d.map);
			if (d.map !== 'custom') throw new Error('did not reach My World');
			await page.evaluate(() => window.__ptcWorker.postMessage({ t: 'call', name: 'editorAction', args: [{ type: 'place', entity: 'barrel', x: 5, y: 5 }] }));
			await page.evaluate(() => window.__ptcWorker.postMessage({ t: 'call', name: 'editorAction', args: [{ type: 'tile', x: 6, y: 6, tile: 4, size: 2 }] }));
			await page.waitForTimeout(1000);
			d = await ask({ t: 'debug' });
			console.log('map stage: entities', JSON.stringify(d.entities));
			if (d.entities.indexOf('barrel') === -1) throw new Error('editor could not place a barrel');
			await page.waitForTimeout(4500);
			const stored = await page.evaluate(() => localStorage.getItem('ptc-map-custom'));
			if (!stored || stored.indexOf('barrel') === -1) throw new Error('map was not saved');
			console.log('OK map edit saved, bytes', stored.length);
			await page.reload();
			await page.waitForSelector('character-select', { timeout: 30000 });
			await page.locator('play-box button', { hasText: 'Play' }).first().click({ timeout: 20000 });
			await page.waitForSelector('#app-game:not([hidden])', { timeout: 60000 });
			await page.waitForTimeout(6000);
			await ask({ t: 'goto', id: 'custom' });
			await page.waitForTimeout(1500);
			d = await ask({ t: 'debug' });
			if (d.map !== 'custom' || d.entities.indexOf('barrel') === -1) throw new Error('barrel did not come back after restart: ' + JSON.stringify(d));
			console.log('OK map survives a restart');
			fs.writeFileSync(path.join(root, '..', 'map-ok'), '1');
		} catch (e) {
			console.log('MAP FAILED:', e.message);
		}
		} catch (e) {
			console.log('WORLD FAILED:', e.message);
			const frames = (firstWorkerError.match(/worker\.js:(\d+)/g) || []).slice(0, 3).map(x => +x.split(':')[1]);
			if (frames.length) {
				const lines = fs.readFileSync(path.join(root, 'local-server', 'worker.js'), 'utf8').split('\n');
				frames.forEach(n => {
					console.log('--- worker.js around line', n);
					for (let i = n - 4; i <= n + 1; i++) console.log(i + ': ' + (lines[i - 1] || '').slice(0, 300));
				});
			}
		}
		process.exit(0);
	} catch (e) {
		console.log('FAILED:', e.message);
		console.log((await page.content()).slice(0, 4000));
		process.exit(1);
	}
});
