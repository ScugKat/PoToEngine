import { PonyState } from '../common/interfaces';

const MAX_TALK_MS = 5000;

// how wide the mouth is for a letter: closed for b/m/p, wide for a/o, and so on
function letterOpenness(ch: string): number {
	if (/[ao]/.test(ch)) return 3;
	if (/[e]/.test(ch)) return 2;
	if (/[iuy]/.test(ch)) return 1;
	if (/[bmpfv]/.test(ch)) return 0;
	if (/[a-z]/.test(ch)) return 1;
	if (/[\s.,!?;:\-]/.test(ch)) return 0;
	return 2; // other scripts and emoji: just flap
}

// start moving a pony's mouth to a chat message
export function startTalking(state: PonyState, message: string, now: number) {
	const text = message.toLowerCase();
	state.talkText = text;
	state.talkStart = now;
	state.talkStep = Math.max(40, Math.min(85, MAX_TALK_MS / Math.max(1, text.length)));
}

// feed a live voice level (0 to 1); the mouth keeps moving for a moment after the last update
export function setTalkLevel(state: PonyState, level: number, now: number) {
	state.talkLevel = level;
	state.talkLevelUntil = now + 200;
}

// mouth openness (0 to 3) right now, or undefined when the pony is not talking
export function getTalkOpenness(state: PonyState, now: number): number | undefined {
	if (state.talkLevel !== undefined && state.talkLevelUntil !== undefined && now < state.talkLevelUntil) {
		const level = state.talkLevel;
		return level < 0.04 ? 0 : level < 0.15 ? 1 : level < 0.35 ? 2 : 3;
	}

	if (state.talkText !== undefined && state.talkStart !== undefined && state.talkStep) {
		const index = Math.floor((now - state.talkStart) / state.talkStep);

		if (index < state.talkText.length) {
			return letterOpenness(state.talkText[index]);
		}

		state.talkText = undefined;
	}

	return undefined;
}
