// The authenticated browser suite supplies its own Auth and RPC transport on loopback.
const fetchLocal = globalThis.fetch;
globalThis.fetch = function (request, options) {
  const url = new URL(typeof request === 'string' || request instanceof URL ? request : request.url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && !['data:', 'blob:'].includes(url.protocol)) {
    throw new Error('External fetch disabled in Central dashboard fixture');
  }
  return fetchLocal(request, options);
};
