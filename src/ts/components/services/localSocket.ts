// Socket-shaped bridge between the game client and the on-device server worker.
import { ClientActions } from '../../client/clientActions';

export function createLocalSocket(clientActions: ClientActions, account: any, pony: any, onError: (e: string) => void): any {
	let worker: Worker | undefined;
	const socket: any = {
		client: clientActions,
		supportsBinary: true,
		isConnected: false,
		lastPacket: 0,
		sentSize: 0,
		receivedSize: 0,
		server: new Proxy({}, {
			get: (_target, name) => (...args: any[]) => {
				worker && worker.postMessage({ t: 'call', name, args });
			},
		}),
		connect() {
			worker = new Worker('/local-server/worker.js');
			(window as any).__ptcWorker = worker;
			worker.addEventListener('message', event => {
				const msg = event.data;
				socket.lastPacket = performance.now();

				if (msg.t === 'ready') {
					socket.isConnected = true;
					(clientActions as any).connected();
				} else if (msg.t === 'call') {
					try {
						(clientActions as any)[msg.name](...msg.args);
					} catch (e) {
						console.error(msg.name, e);
					}
				} else if (msg.t === 'saveMap') {
					try {
						localStorage.setItem('ptc-map-' + msg.id, msg.json);
					} catch (e) {
						console.error('could not save map', e);
					}
				} else if (msg.t === 'closed') {
					socket.disconnect();
				} else if (msg.t === 'error') {
					console.error('[local server]', msg.message);

					if (!socket.isConnected) {
						onError(msg.message);
					}
				}
			});
			const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(clientActions))
				.filter(name => ['constructor', 'connected', 'disconnected', 'invalidVersion'].indexOf(name) === -1);
			let savedMap: string | null = null;

			try {
				savedMap = localStorage.getItem('ptc-map-custom');
			} catch { }

			worker.postMessage({ t: 'start', methods, account, pony, savedMap });
		},
		disconnect() {
			if (worker) {
				const old = worker;
				old.postMessage({ t: 'flush' });
				setTimeout(() => old.terminate(), 500);
				worker = undefined;
			}

			if (socket.isConnected) {
				socket.isConnected = false;
				(clientActions as any).disconnected();
			}
		},
	};
	return socket;
}
