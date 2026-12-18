// On-device replacement for the account and pony HTTP API, used by the Android app.
import { AccountData, PonyObject, GameStatus } from '../../common/interfaces';
import { version } from '../../client/data';
import { getEntityTypesAndNames } from '../../common/entities';
import * as entities from '../../common/entities';
import { randomString } from '../../common/stringUtils';

const ACCOUNT_KEY = 'ptc-account';
const PONIES_KEY = 'ptc-ponies';

export const isLocalApp = typeof document !== 'undefined' && document.body.getAttribute('data-offline') === 'true';

function read<T>(key: string, fallback: T): T {
	const value = localStorage.getItem(key);
	return value ? JSON.parse(value) : fallback;
}

function write(key: string, value: any) {
	localStorage.setItem(key, JSON.stringify(value));
}

let cachedEditorInfo: any;

// the list of objects the editor can place (the real server builds this for moderators)
function editorInfo() {
	if (!cachedEditorInfo) {
		const names = Object.keys(entities)
			.filter(key => typeof (entities as any)[key] === 'function' && ['getEntityType', 'getEntityTypeName', 'createAnEntity', 'createEntity', 'pony', 'createBaseEntity', 'getEntityTypesAndNames'].indexOf(key) === -1);
		const nameToTypes: any[] = [];
		const good: string[] = [];

		for (const name of names) {
			try {
				const created = (entities as any)[name](0, 0);
				const array = Array.isArray(created) ? created : [created];
				const types = array.map((e: any) => e.type);

				if (types.every((t: any) => typeof t === 'number')) {
					nameToTypes.push({ name, types });
					good.push(name);
				}
			} catch { }
		}

		cachedEditorInfo = { typeToName: getEntityTypesAndNames(), nameToTypes, names: good };
	}

	return cachedEditorInfo;
}

function getAccount(): AccountData {
	const account = read<AccountData>(ACCOUNT_KEY, {
		id: 'local',
		name: 'Local',
		birthdate: '2000-01-01',
		settings: { defaultServer: 'local' },
		characterCount: 0,
		flags: 0,
		roles: ['mod'],
	} as AccountData);
	const ponies = read<PonyObject[]>(PONIES_KEY, []);
	account.settings = { ...account.settings, defaultServer: 'local' };
	return { ...account, roles: ['mod'], editor: editorInfo(), ponies, characterCount: ponies.length } as any;
}

function handle(url: string, data: any): any {
	const ponies = read<PonyObject[]>(PONIES_KEY, []);

	switch (url) {
		case '/api1/account':
			return getAccount();
		case '/api/account-characters':
			return ponies;
		case '/api/account-update':
		case '/api/account-settings': {
			const account = getAccount();
			const updated = url === '/api/account-update' ?
				{ ...account, ...data.account } :
				{ ...account, settings: { ...account.settings, ...data.settings } };
			delete updated.ponies;
			write(ACCOUNT_KEY, updated);

			if (url === '/api/account-settings') {
				const worker = (window as any).__ptcWorker;
				worker && worker.postMessage({ t: 'settings', settings: updated.settings });
			}

			return updated;
		}
		case '/api/pony/save': {
			const pony: PonyObject = { ...data.pony, id: data.pony.id || randomString(24), lastUsed: new Date().toISOString() };
			write(PONIES_KEY, [...ponies.filter(p => p.id !== pony.id), pony]);
			return pony;
		}
		case '/api/pony/remove':
			write(PONIES_KEY, ponies.filter(p => p.id !== data.id));
			return {};
		case '/api/get-friends':
		case '/api/get-hides':
			return [];
		case '/api/game/join':
			return { token: 'local' };
		default:
			return {};
	}
}

export function localPost<T>(url: string, data: any): Promise<T> {
	return new Promise<T>(resolve => resolve(handle(url, data)));
}

export function localStatus(): Promise<GameStatus> {
	const server = {
		id: 'local', name: 'Offline world', path: '', desc: 'On this device', flag: '', host: '',
		online: 0, offline: false, dead: false, filter: false,
	};
	return Promise.resolve({ version: version!, servers: [server] } as any);
}
