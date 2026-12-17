// Turns the production build into a static site that runs without the server.
const fs = require('fs');
const path = require('path');
const pug = require('pug');
const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
const assets = path.join(root, 'build', 'assets');
const copy = (from, to) => {
	if (fs.statSync(from).isDirectory()) {
		if (!fs.existsSync(to)) fs.mkdirSync(to);
		fs.readdirSync(from).forEach(f => copy(path.join(from, f), path.join(to, f)));
	} else if (!/\.map$/.test(from)) {
		fs.writeFileSync(to, fs.readFileSync(from));
	}
};
fs.mkdirSync(out);
copy(path.join(root, 'public'), out);
copy(assets, path.join(out, 'assets'));
const find = (dir, re) => {
	const file = fs.readdirSync(path.join(assets, dir)).find(f => re.test(f));
	if (!file) throw new Error('Not found: ' + re);
	return dir + '/' + file;
};
const read = f => fs.readFileSync(path.join(assets, f));
let html = pug.compileFile(path.join(root, 'views', 'index.pug'))({
	host: 'https://localhost/', base: '/', title: 'Pony Town Client', description: '',
	version: '0.1', production: true, local: 'true', noindex: true,
	logo: '', loadingImage: 'data:image/png;base64,' + read(find('images', /^logo-gray.*\.png$/)).toString('base64'),
	inlineStyle: fs.readFileSync(path.join(assets, fs.readdirSync(path.join(assets, 'styles')).some(f => /^style-inline/.test(f)) ? find('styles', /^style-inline.*\.css$/) : fs.readdirSync(assets).find(f => /^style-inline.*\.css$/.test(f))), 'utf8'),
	style: '/assets/' + find('styles', /^style-[a-f0-9]{10}\.css$/),
	script: '/assets/' + find('scripts', /^bootstrap-[a-f0-9]{10}\.js$/),
	oauthProviders: [],
});
html = html.replace('<body ', '<body data-offline="true" ');
html = html.replace('</head>', '<style>play-box, play-notice, discord-button, visit-pt-button { display: none !important; }</style></head>');
fs.writeFileSync(path.join(out, 'index.html'), html);
