import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';

export function loopbackHost(host) {
  return typeof host === 'string' && (host === 'localhost' || host === '::1' || host === '[::1]' ||
    /^127(?:\.(?:\d{1,3})){3}$/.test(host) && host.split('.').every(part => Number(part) <= 255));
}

export function isolatedUrl(input) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (!['http:', 'https:'].includes(url.protocol) || !loopbackHost(url.hostname) || url.username || url.password) {
    throw Error('ISOLATED_NETWORK_DENIED');
  }
  return url;
}

const originalFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  isolatedUrl(input);
  return originalFetch(input, { ...init, redirect: 'error' });
};

const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const options = typeof first === 'object' && first !== null ? first :
    { port: first, host: typeof args[1] === 'string' ? args[1] : 'localhost' };
  const pipe = options.path ?? (typeof first === 'string' && !/^\d+$/.test(first) ? first : undefined);
  if (pipe !== undefined && (!options.port || pipe === first)) {
    const localPipe = typeof pipe === 'string' && (process.platform === 'win32'
      ? /^\\\\\.\\pipe\\[^\\/]+$/i.test(pipe)
      : pipe.startsWith('/') && !pipe.startsWith('//'));
    if (!localPipe) throw Error('ISOLATED_NETWORK_DENIED');
    return originalConnect.apply(this, args);
  }
  if (!loopbackHost(options.host ?? options.hostname ?? 'localhost') || options.lookup) {
    throw Error('ISOLATED_NETWORK_DENIED');
  }
  return originalConnect.apply(this, args);
};
syncBuiltinESMExports();
