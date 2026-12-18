// Voice rooms: talk to other people by sharing a room code. Audio goes straight between phones
// (WebRTC); PeerJS's free public service is only used to introduce the phones to each other.
import { setTalkLevel } from '../common/talk';

const PEERJS_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const MAX_PEOPLE = 6; // everyone connects to everyone, so keep rooms small

export interface VoiceMember {
	id: string;
	name: string;
	level: number;
	audio?: HTMLAudioElement;
	volume: number;
}

export const voice = {
	status: 'off' as 'off' | 'connecting' | 'in-room',
	error: '',
	room: '',
	muted: false,
	members: [] as VoiceMember[],
	getPlayer: (() => undefined) as () => any,
	myName: 'Pony',
};

let Peer: any;
let peer: any;
let hostPeer: any;
let stream: MediaStream | undefined;
let context: AudioContext | undefined;
let timer: any;
const calls: { [id: string]: any } = {};
const conns: { [id: string]: any } = {};
const names: { [id: string]: string } = {};

function loadPeerJs(): Promise<void> {
	if ((window as any).Peer) {
		Peer = (window as any).Peer;
		return Promise.resolve();
	}

	return new Promise<void>((resolve, reject) => {
		const script = document.createElement('script');
		script.src = PEERJS_URL;
		script.onload = () => { Peer = (window as any).Peer; resolve(); };
		script.onerror = () => reject(new Error('Could not reach the internet to set up voice.'));
		document.head.appendChild(script);
	});
}

function watchLevel(source: MediaStream, onLevel: (level: number) => void) {
	const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
	const ctx = new AudioCtx() as AudioContext;
	const analyser = ctx.createAnalyser();
	analyser.fftSize = 1024;
	ctx.createMediaStreamSource(source).connect(analyser);
	const data = new Uint8Array(analyser.fftSize);
	const id = setInterval(() => {
		analyser.getByteTimeDomainData(data);
		let sum = 0;

		for (let i = 0; i < data.length; i++) {
			const v = (data[i] - 128) / 128;
			sum += v * v;
		}

		onLevel(Math.min(1, Math.sqrt(sum / data.length) * 3));
	}, 60);
	return () => { clearInterval(id); ctx.close(); };
}

const stoppers: { [id: string]: () => void } = {};

function addMember(id: string, name: string) {
	if (!voice.members.some(m => m.id === id)) {
		voice.members.push({ id, name, level: 0, volume: 1 });
	}
}

function removeMember(id: string) {
	const m = voice.members.find(x => x.id === id);

	if (m && m.audio) {
		m.audio.pause();
		m.audio.srcObject = null;
	}

	stoppers[id] && stoppers[id]();
	delete stoppers[id];
	voice.members = voice.members.filter(x => x.id !== id);
	delete calls[id];
	delete conns[id];
}

function onRemoteStream(id: string, remote: MediaStream) {
	const member = voice.members.find(m => m.id === id);

	if (!member || member.audio) return;

	const audio = new Audio();
	audio.srcObject = remote;
	audio.autoplay = true;
	audio.volume = member.volume;
	member.audio = audio;
	audio.play().catch(() => { });
	stoppers[id] = watchLevel(remote, level => member.level = level);
}

function callPeer(id: string) {
	if (calls[id] || !peer || !stream) return;
	const call = peer.call(id, stream);
	calls[id] = call;
	call.on('stream', (remote: MediaStream) => onRemoteStream(id, remote));
	call.on('close', () => removeMember(id));
	call.on('error', () => removeMember(id));
}

function handleData(conn: any, data: any) {
	if (!data) return;

	if (data.t === 'hello') {
		names[conn.peer] = data.name;
		conns[conn.peer] = conn;
		addMember(conn.peer, data.name);
		// the room host also introduces everyone to each other
		if (hostPeer) {
			conn.send({ t: 'people', people: voice.members.map(m => ({ id: m.id, name: m.name })).concat([{ id: peer.id, name: voice.myName }]) });
			Object.keys(conns).forEach(id => id !== conn.peer && conns[id].send({ t: 'joined', id: conn.peer, name: data.name }));
		}
	} else if (data.t === 'people') {
		data.people.forEach((p: any) => { if (p.id !== peer.id) { addMember(p.id, p.name); callPeer(p.id); } });
	} else if (data.t === 'joined') {
		addMember(data.id, data.name);
	}
}

function setUpPeer(p: any, isHost: boolean) {
	p.on('call', (call: any) => {
		call.answer(stream);
		calls[call.peer] = call;
		addMember(call.peer, names[call.peer] || 'Someone');
		call.on('stream', (remote: MediaStream) => onRemoteStream(call.peer, remote));
		call.on('close', () => removeMember(call.peer));
	});
	p.on('connection', (conn: any) => {
		conn.on('data', (d: any) => handleData(conn, d));
		conn.on('close', () => removeMember(conn.peer));
	});
}

export function joinVoiceRoom(code: string, name: string): Promise<void> {
	leaveVoiceRoom();
	voice.error = '';
	voice.status = 'connecting';
	voice.room = code.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
	voice.myName = name;

	if (!voice.room) {
		voice.status = 'off';
		voice.error = 'Type a room code first (letters and numbers).';
		return Promise.resolve();
	}

	const hostId = 'ptcroom-' + voice.room;

	return loadPeerJs()
		.then(() => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }))
		.then(s => {
			stream = s;
			stream.getAudioTracks().forEach(t => t.enabled = !voice.muted);
			// my own pony's mouth follows my voice
			const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
			context = new AudioCtx();
			timer = watchLevel(s, level => {
				const player = voice.getPlayer();
				player && player.ponyState && !voice.muted && setTalkLevel(player.ponyState, level, Date.now());
			});
			return new Promise<void>((resolve, reject) => {
				// the first person in a room claims its host name; everyone else connects to the host
				const tryHost = new Peer(hostId);
				tryHost.on('open', () => {
					hostPeer = tryHost;
					peer = tryHost;
					setUpPeer(peer, true);
					voice.status = 'in-room';
					resolve();
				});
				tryHost.on('error', (e: any) => {
					if (e && e.type === 'unavailable-id') {
						tryHost.destroy();
						peer = new Peer();
						peer.on('open', () => {
							setUpPeer(peer, false);
							const conn = peer.connect(hostId, { reliable: true });
							conn.on('open', () => {
								conns[hostId] = conn;
								names[hostId] = 'Host';
								addMember(hostId, 'Host');
								conn.send({ t: 'hello', name });
								callPeer(hostId);
								voice.status = 'in-room';
								resolve();
							});
							conn.on('data', (d: any) => handleData(conn, d));
							conn.on('close', () => removeMember(hostId));
						});
						peer.on('error', (err: any) => reject(new Error('Could not join the room: ' + (err && err.type || err))));
					} else {
						reject(new Error('Could not set up voice: ' + (e && e.type || e)));
					}
				});

				if (voice.members.length > MAX_PEOPLE) reject(new Error('Room is full'));
			});
		})
		.catch(e => {
			leaveVoiceRoom();
			voice.error = e && e.message || String(e);
		});
}

export function leaveVoiceRoom() {
	Object.keys(stoppers).forEach(id => stoppers[id]());
	voice.members.slice().forEach(m => removeMember(m.id));
	Object.keys(calls).forEach(id => { try { calls[id].close(); } catch { } delete calls[id]; });
	timer && timer();
	timer = undefined;
	stream && stream.getTracks().forEach(t => t.stop());
	stream = undefined;
	context && context.close();
	context = undefined;

	try { peer && peer.destroy(); } catch { }
	peer = undefined;
	hostPeer = undefined;
	voice.members = [];
	voice.status = 'off';
}

export function setVoiceMuted(muted: boolean) {
	voice.muted = muted;
	stream && stream.getAudioTracks().forEach(t => t.enabled = !muted);
}

export function setMemberVolume(member: VoiceMember, volume: number) {
	member.volume = volume;
	member.audio && (member.audio.volume = volume);
}
