// Stand-ins for server-only modules that the offline world never really uses.
const noop = () => { };
module.exports = {
	pathTo: (...parts) => parts.join('/'), root: '', store: 'store',
	config: {}, version: '', description: '', args: {},
	liveSettings: { updating: false, shutdown: false },
	createCanvas: noop, loadImage: noop,
	getOriginFromHTTP: () => undefined, getOrigin: () => undefined,
	allEntities: [], providers: [],
	createNotifyUpdate: () => noop, createShutdownServer: () => noop,
};
