const noop = () => { };
module.exports = {
	logger: console, log: noop, chat: noop, system: noop, admin: noop, logServer: noop, logPatreon: noop,
	logPerformance: noop, systemMessage: () => '', formatMessage: () => '',
};
