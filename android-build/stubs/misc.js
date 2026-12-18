// Stand-ins for server-only modules that the offline world never really uses.
const noop = () => { };

// names the map editor may place (same list the real server builds)
function editorEntityNames() {
	const entities = require('../../src/ts/common/entities');
	const exclude = ['getEntityType', 'getEntityTypeName', 'createAnEntity', 'createEntity', 'pony', 'createBaseEntity', 'getEntityTypesAndNames'];
	return Object.keys(entities).filter(k => typeof entities[k] === 'function' && exclude.indexOf(k) === -1);
}
module.exports = {
	pathTo: (...parts) => parts.join('/'), root: '', store: 'store',
	config: {}, version: '', description: '', args: {},
	liveSettings: { updating: false, shutdown: false },
	createCanvas: noop, loadImage: noop,
	getOriginFromHTTP: () => undefined, getOrigin: () => undefined,
	allEntities: editorEntityNames(), providers: [],
	createNotifyUpdate: () => noop, createShutdownServer: () => noop,
};
