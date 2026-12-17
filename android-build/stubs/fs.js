const read = path => {
	const text = self.__ptcFiles[String(path).split('/').pop()];
	if (text === undefined) throw new Error('File not available on device: ' + path);
	return text;
};
const unsupported = () => Promise.reject(new Error('Saving files is not available yet'));
module.exports = {
	readFileSync: read, readFileAsync: p => Promise.resolve(read(p)),
	writeFileAsync: unsupported, writeFileSync: () => { }, readdirSync: () => [], existsSync: () => false,
};
