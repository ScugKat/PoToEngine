// Prints how a bundled node polyfill got pulled into the worker: the import chain back to our own code.
const stats = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
const modules = new Map();
const collect = st => {
	(st.modules || []).forEach(m => {
		modules.set(m.name, m);
		(m.modules || []).forEach(sub => modules.set(sub.name, sub));
	});
	(st.children || []).forEach(collect);
};
collect(stats);
console.log('modules found:', modules.size, 'keys:', Object.keys(stats).join(','));
const target = process.argv[3];
const start = [...modules.keys()].find(n => n.includes(target));
console.log('target:', start);
if (!start) process.exit(0);
const seen = new Set([start]);
let queue = [[start]];
while (queue.length) {
	const chain = queue.shift();
	const mod = modules.get(chain[chain.length - 1]);
	const parents = ((mod && mod.reasons) || []).map(r => r.moduleName).filter(Boolean);
	for (const p of parents) {
		if (seen.has(p)) continue;
		seen.add(p);
		const next = chain.concat(p);
		if (!/node_modules/.test(p) && !/^\(webpack\)/.test(p)) {
			console.log('CHAIN:\n  ' + next.join('\n  <- '));
			process.exit(0);
		}
		queue.push(next);
	}
}
console.log('no chain found');
