const http = require('node:http');
const dgram = require('node:dgram');
const { randomBytes, randomInt, timingSafeEqual } = require('node:crypto');
const { networkInterfaces } = require('node:os');

const PORT = 47853;
const MAX_BYTES = 8_000_000;
const DISCOVER = 'SKITTO_PRINT_DISCOVER_V1';
const DISCOVER_REPLY = 'SKITTO_PRINT_READY_V1';
const isPrivate = address => /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address);

function localAddresses() {
  return Object.values(networkInterfaces()).flat()
    .filter(entry => entry.family === 'IPv4' && !entry.internal && isPrivate(entry.address))
    .map(entry => entry.address);
}

function createReceiver(print, { host = '0.0.0.0', port = PORT } = {}) {
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  const token = randomBytes(16).toString('base64url');
  let failedPairings = [];
  let busy = false;
  const server = http.createServer(async (request, response) => {
    const reply = (statusCode, message) => {
      response.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
      response.end(message);
    };
    const peer = request.socket.remoteAddress || '';
    if (!isPrivate(peer) && peer !== '127.0.0.1') return reply(403, 'Local network only.');
    if (request.method !== 'POST') return reply(404, 'Unknown route.');
    const candidate = Buffer.from(request.headers['x-skitto-code'] || '');
    if (request.url === '/pair') {
      const now = Date.now();
      failedPairings = failedPairings.filter(time => now - time < 60_000);
      if (failedPairings.length >= 5) return reply(429, 'Too many attempts. Wait a minute and try again.');
      const pairingCode = Buffer.from(code);
      if (candidate.length !== pairingCode.length || !timingSafeEqual(candidate, pairingCode)) {
        failedPairings.push(now);
        return reply(403, 'Pairing code was refused.');
      }
      return reply(200, token);
    }
    if (request.url !== '/print') return reply(404, 'Unknown route.');
    const secret = Buffer.from(token);
    if (candidate.length !== secret.length || !timingSafeEqual(candidate, secret)) {
      return reply(403, 'Pairing code was refused.');
    }
    if (busy) return reply(409, 'PC is busy printing another sheet.');
    const length = Number(request.headers['content-length']);
    if (request.headers['content-type'] !== 'image/jpeg' ||
        !Number.isSafeInteger(length) || length < 4 || length > MAX_BYTES) {
      return reply(400, 'Invalid photo sheet.');
    }
    busy = true;
    try {
      const parts = [];
      for await (const part of request) parts.push(part);
      const image = Buffer.concat(parts, length);
      if (image[0] !== 0xff || image[1] !== 0xd8) return reply(400, 'Invalid JPEG.');
      await print(image);
      reply(200, 'Sent to the Windows print queue.');
    } catch (error) {
      if (!response.destroyed) reply(500, error.message || 'The PC could not queue the print.');
    } finally {
      busy = false;
    }
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  const discovery = dgram.createSocket('udp4');
  discovery.on('message', (message, peer) => {
    if ((isPrivate(peer.address) || peer.address === '127.0.0.1') && message.toString() === DISCOVER) {
      discovery.send(DISCOVER_REPLY, peer.port, peer.address, () => {});
    }
  });
  discovery.on('error', error => console.error('Phone discovery unavailable:', error.message));
  server.on('close', () => {
    try { discovery.close(); } catch (error) { if (error.code !== 'ERR_SOCKET_DGRAM_NOT_RUNNING') throw error; }
  });
  return {
    code, server,
    start: () => new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        const activePort = server.address().port;
        discovery.bind(activePort, host);
        resolve(activePort);
      });
    }),
  };
}

module.exports = { createReceiver, localAddresses };
