// Moves your own pony's mouth with your microphone. Nothing is recorded or sent anywhere.
import { PonyTownGame } from './game';
import { setTalkLevel } from '../common/talk';

const KEY = 'ptc-mic-mouth';
let stream: MediaStream | undefined;
let context: AudioContext | undefined;
let timer: any;

export function isMicMouthWanted() {
	try {
		return localStorage.getItem(KEY) === '1';
	} catch {
		return false;
	}
}

export function isMicMouthOn() {
	return !!stream;
}

export function stopMicMouth() {
	if (timer) clearInterval(timer);
	timer = undefined;
	stream && stream.getTracks().forEach(t => t.stop());
	stream = undefined;
	context && context.close();
	context = undefined;
}

// resolves to an error message, or undefined when the mic is on
export function startMicMouth(game: PonyTownGame): Promise<string | undefined> {
	if (stream) return Promise.resolve(undefined);

	if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
		return Promise.resolve('This device does not allow microphone access.');
	}

	return navigator.mediaDevices.getUserMedia({ audio: true })
		.then(s => {
			stream = s;
			const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
			context = new AudioCtx() as AudioContext;
			const analyser = context.createAnalyser();
			analyser.fftSize = 1024;
			context.createMediaStreamSource(s).connect(analyser);
			const data = new Uint8Array(analyser.fftSize);

			timer = setInterval(() => {
				analyser.getByteTimeDomainData(data);
				let sum = 0;

				for (let i = 0; i < data.length; i++) {
					const v = (data[i] - 128) / 128;
					sum += v * v;
				}

				const level = Math.min(1, Math.sqrt(sum / data.length) * 3);
				const player = game.player as any;
				player && player.ponyState && setTalkLevel(player.ponyState, level, Date.now());
				(window as any).__ptcMicLevel = level;
			}, 50);
			return undefined;
		})
		.catch(e => 'Could not use the microphone: ' + (e && e.message || e));
}

export function setMicMouth(game: PonyTownGame, on: boolean): Promise<string | undefined> {
	try {
		localStorage.setItem(KEY, on ? '1' : '0');
	} catch { }

	if (!on) {
		stopMicMouth();
		return Promise.resolve(undefined);
	}

	return startMicMouth(game);
}
