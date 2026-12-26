// Optional private development listener. No generic proxy, request forwarding or Sheets access.
const http = require('node:http');
const { isIPv4 } = require('node:net');
const { HOST, PORT, NODE_ENV } = require('../config/env');

function privateAddress(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}

async function healthOnly(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!privateAddress(req.socket.remoteAddress) || req.method !== 'GET' || req.url !== '/api/health') {
    return res.writeHead(404).end();
  }
  res.setHeader('Content-Type', 'application/json');
  try {
    const host = HOST === '::1' ? '[::1]' : HOST;
    const response = await fetch(`http://${host}:${PORT}/api/health`, {
      redirect: 'error', signal: AbortSignal.timeout(2500),
    });
    const message = 'wildTasks backend is running';
    const body = await response.json();
    if (response.ok && body.success === true && body.message === message) {
      return res.end(JSON.stringify({ success: true, message }));
    }
  } catch {
    // Do not forward diagnostics.
  }
  res.writeHead(503).end(JSON.stringify({ success: false, message: 'Backend unavailable' }));
}

if (require.main === module) {
  const ip = process.argv[2];
  if (NODE_ENV !== 'development' || !privateAddress(ip)) throw new Error('Supply a private development IPv4 address.');
  http.createServer(healthOnly).listen(PORT, ip, error => {
    if (error) {
      console.error('Health listener failed', error.code);
      process.exitCode = 1;
    } else console.log('Private development health listener ready.');
  });
}
module.exports = { healthOnly, privateAddress };
