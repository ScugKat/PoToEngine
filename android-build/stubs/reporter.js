const noop = () => { };
module.exports = {
	create: () => ({ info: noop, warn: noop, warnLog: noop, danger: noop, error: e => console.error(e), system: noop, systemLog: noop, setPony: noop }),
};
