// On-device replacement for the account and pony HTTP API, used by the Android app.
import { AccountData, PonyObject, GameStatus } from '../../common/interfaces';
import { version } from '../../client/data';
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

function getAccount(): AccountData {
	const account = read<AccountData>(ACCOUNT_KEY, {
		id: 'local',
		name: 'Local',
		birthdate: '2000-01-01',
		settings: {},
		characterCount: 0,
		flags: 0,
	} as AccountData);
	const ponies = read<PonyObject[]>(PONIES_KEY, []);
	return { ...account, ponies, characterCount: ponies.length };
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
			throw new Error('Playing is not available in this build yet');
		default:
			return {};
	}
}

export function localPost<T>(url: string, data: any): Promise<T> {
	return new Promise<T>(resolve => resolve(handle(url, data)));
}

export function localStatus(): Promise<GameStatus> {
	return Promise.resolve({ version: version!, servers: [] });
}
