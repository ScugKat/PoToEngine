// The browser build of ag-sockets has no server-side @Socket decorator; the on-device server only needs it to be a no-op.
const browser = require('ag-sockets/dist/browser');
module.exports = Object.assign({}, browser, { Socket: () => target => target });
