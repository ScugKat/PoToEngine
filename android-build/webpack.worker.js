const path = require('path');
const webpack = require('webpack');
const stub = name => path.join(__dirname, 'stubs', name + '.js');
const replace = (re, name) => new webpack.NormalModuleReplacementPlugin(re, stub(name));
module.exports = {
	mode: 'production',
	target: 'webworker',
	context: path.join(__dirname, '..'),
	entry: './android-build/worker.js',
	output: { path: path.join(__dirname, '..', 'www', 'local-server'), filename: 'worker.js' },
	devtool: false,
	optimization: { minimize: false },
	performance: { hints: false },
	resolve: {
		extensions: ['.ts', '.js'],
		alias: {
			fs: stub('fs'),
			'ag-sockets$': 'ag-sockets/dist/browser',
		},
	},
	node: { process: false, fs: false, child_process: 'empty', net: 'empty', tls: 'empty', module: 'empty' },
	module: {
		rules: [{ test: /\.ts$/, loader: 'ts-loader', options: { onlyCompileBundledFiles: true } }],
	},
	plugins: [
		replace(/[\\/.]db$/, 'db'),
		replace(/[\\/.]logger$/, 'logger'),
		replace(/[\\/.]reporter$/, 'reporter'),
		replace(/[\\/.](paths|config|liveSettings|canvasUtilsNode|originUtils)$/, 'misc'),
		replace(/api[\\/](account|internal|admin-accounts)$/, 'misc'),
		replace(/[\\/](oauth|authUtils)$/, 'misc'),
		new webpack.DefinePlugin({ DEVELOPMENT: false, TOOLS: false, SERVER: true, BETA: false, TIMING: false, TESTS: false }),
		new webpack.IgnorePlugin(/^\.\/locale$/, /moment$/),
	],
};
