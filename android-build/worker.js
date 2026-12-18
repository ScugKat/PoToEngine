// Entry point for the on-device game server. Runs the stock World and ServerActions in a Web Worker.
self.global = self;
self.process = { env: {}, argv: [], browser: true, version: 'v10.0.0', versions: {}, uptime: () => performance.now() / 1000, memoryUsage: () => ({}), hrtime: () => { const t = performance.now(); return [Math.floor(t / 1000), Math.floor((t % 1000) * 1e6)]; }, nextTick: f => Promise.resolve().then(f) };
const files = {};
self.__ptcFiles = files;
let world, actions, client;

function load(url, type) {
	return fetch(url).then(r => {
		if (!r.ok) throw new Error(`${url}: ${r.status}`);
		return type === 'binary' ? r.arrayBuffer() : r.text();
	});
}

function fail(e) {
	postMessage({ t: 'error', message: String(e && (e.stack || e.message) || e) });
}

function start(msg) {
	const maps = ['main.json', 'cave.json', 'island.json', 'custom.json'];
	return Promise.all([
		load('/local-server/pony.bin', 'binary'),
		...maps.map(m => load(`/local-server/${m}`).then(text => files[m] = text)),
	]).then(([bin]) => {
		const { normalSpriteSheet } = require('../src/ts/generated/sprites');
		normalSpriteSheet.data = { width: 512, height: 512, data: new Uint8ClampedArray(bin) };
		require('../src/ts/client/tileUtils').initializeTileHeightmaps();

		const { World } = require('../src/ts/server/world');
		const { ServerActions } = require('../src/ts/server/serverActions');
		const { PartyService } = require('../src/ts/server/services/party');
		const { NotificationService } = require('../src/ts/server/services/notification');
		const { FriendsService } = require('../src/ts/server/services/friends');
		const { HidingService } = require('../src/ts/server/services/hiding');
		const { SupporterInvitesService } = require('../src/ts/server/services/supporterInvites');
		const { CounterService } = require('../src/ts/server/services/counter');
		const { createSay } = require('../src/ts/server/chat');
		const commandsModule = require('../src/ts/server/commands');
		const { createMove } = require('../src/ts/server/move');
		const playerUtils = require('../src/ts/server/playerUtils');
		const { createMainMap } = require('../src/ts/server/maps/mainMap');
		const { createCaveMap } = require('../src/ts/server/maps/caveMap');
		const { createIslandMap } = require('../src/ts/server/maps/islandMap');
		const { createHouseMap } = require('../src/ts/server/maps/houseMap');

		const noop = () => { };
		const server = { id: 'local', name: 'Offline world', path: '', flags: { test: true } };
		const settings = {};
		const getSettings = () => settings;
		const live = { updating: false, shutdown: false };
		const notifications = new NotificationService();
		const party = new PartyService(notifications, noop);
		const friends = new FriendsService(notifications, noop);
		const hiding = new HidingService(1000, notifications, () => client, noop);
		const supporterInvites = new SupporterInvitesService({}, notifications, noop);
		world = new World(server, party, friends, hiding, notifications, getSettings, live,
			{ stats: () => ({ sent: 0, received: 0, sentPackets: 0, receivedPackets: 0 }) });
		world.options.restoreTerrain = false;
		world.maps.push(createMainMap(world));
		world.maps.push(createCaveMap(world));
		const island = createIslandMap(world, false);
		island.id = 'public-island';
		world.maps.push(island);
		const house = createHouseMap(world, false);
		house.id = 'public-house';
		world.maps.push(house);

		const commands = commandsModule.createCommands(world);
		const runCommand = commandsModule.createRunCommand(
			{ world, notifications, random: (a, b) => Math.floor(a + Math.random() * (b - a + 1)), liveSettings: live, party }, commands);
		const say = createSay(world, runCommand, noop, noop, noop, noop,
			commandsModule.getSpamCommandNames(commands), () => 0 /* Suspicious.No */);
		const move = createMove(new CounterService(60 * 60 * 1000));
		const states = new CounterService(10 * 1000);

		let last = Date.now();
		let frames = 0;
		world.initialize(last);
		setInterval(() => {
			try {
				const now = Date.now();
				world.update(now - last, now);
				last = now;
				if (++frames >= 10) {
					frames = 0;
					world.sparseUpdate(now);
					if (client) client.lastPacket = now;
					postMessage({ t: 'beat' });
				}
			} catch (e) {
				fail(e);
			}
		}, 100);

		const account = Object.assign({}, msg.account, { _id: msg.account.id, settings: msg.account.settings || {} });
		const character = Object.assign({}, msg.pony, { _id: msg.pony.id, account: msg.account.id, flags: 0 });
		client = {
			tokenData: { account, character },
			tokenId: 'local',
			isConnected: true,
			disconnect() {
				postMessage({ t: 'closed' });
			},
		};
		msg.methods.forEach(name => client[name] = (...args) => postMessage({ t: 'call', name, args }));
		playerUtils.createClientAndPony(client, [], [], server, world, states);
		const accountService = {
			update: () => Promise.resolve(),
			updateSettings: (a, s) => (Object.assign(a.settings, s), Promise.resolve()),
			refreshSettings: () => Promise.resolve(),
			updateAccount: () => Promise.resolve(),
			updateCharacterState: () => Promise.resolve(),
		};
		actions = new ServerActions(client, world, notifications, party, supporterInvites, getSettings, server,
			say, move, hiding, states, accountService, () => Promise.resolve(), playerUtils.findClientByEntityId, friends);
		postMessage({ t: 'ready' });
		actions.connected();
	});
}

onmessage = e => {
	const msg = e.data;
	try {
		if (msg.t === 'start') {
			start(msg).catch(fail);
		} else if (msg.t === 'call') {
			Promise.resolve(actions[msg.name](...msg.args)).catch(fail);
		} else if (msg.t === 'debug') {
			postMessage({ t: 'debug', x: client.pony.x, y: client.pony.y, map: client.map.id });
		}
	} catch (err) {
		fail(err);
	}
};
