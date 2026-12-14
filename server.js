/*  Holiday Trivia Showdown — live game server
    Zero dependencies. Requires Node.js 16+.
    Run:   node server.js
    Opts:  PORT=3000  HOST_PIN=2026  (environment variables)            */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const E = require('./engine.js');

const PORT = Number(process.env.PORT) || 3000;
const HOST_PIN = String(process.env.HOST_PIN || '2026');
const STATE_FILE = path.join(__dirname, 'game-state.json');
const INDEX = path.join(__dirname, 'index.html');

let state = E.init();
try {
  const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  if (saved && saved.v === 1) state = Object.assign(E.init(), saved);
} catch (_) { /* fresh game */ }

const hostTokens = new Set();
const clients = new Set();
let saveTimer = null;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(STATE_FILE, JSON.stringify(state), () => {}), 150);
}
function push(c) {
  try { c.res.write('data: ' + JSON.stringify(E.view(state, { id: c.id, host: c.host })) + '\n\n'); } catch (_) {}
}
function broadcast() { clients.forEach(push); }
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', ch => { d += ch; if (d.length > 10000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return fs.createReadStream(INDEX).pipe(res);
    }
    if (req.method === 'GET' && url.pathname === '/engine.js') {
      // In live mode the browser never receives the answer key.
      res.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-store' });
      return res.end('window.TRIVIA_MODE="server";');
    }
    if (req.method === 'GET' && url.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      const c = { res, id: url.searchParams.get('id') || null, host: hostTokens.has(url.searchParams.get('token') || '') };
      clients.add(c);
      push(c);
      const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch (_) {} }, 20000);
      req.on('close', () => { clearInterval(hb); clients.delete(c); });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/host-login') {
      const b = await readBody(req);
      if (String(b.pin || '') !== HOST_PIN) return json(res, 403, { ok: false, error: 'That host PIN is not correct.' });
      const token = crypto.randomBytes(16).toString('hex');
      hostTokens.add(token);
      return json(res, 200, { ok: true, token });
    }
    if (req.method === 'POST' && url.pathname === '/api/action') {
      const b = await readBody(req);
      const a = b.action || {};
      const isHostAction = E.HOST_ACTIONS.indexOf(a.type) >= 0;
      if (isHostAction && !hostTokens.has(b.token)) return json(res, 403, { ok: false, error: 'Host access required. Please sign in as host again.' });
      if (!isHostAction && a.type !== 'join' && !(a.id && state.players[a.id])) return json(res, 401, { ok: false, error: 'Your session expired. Please join again.' });
      const r = E.apply(state, a);
      if (r.ok) { persist(); broadcast(); }
      return json(res, r.ok ? 200 : 400, r);
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (e) {
    json(res, 400, { ok: false, error: 'Bad request.' });
  }
});

server.listen(PORT, () => {
  const ips = [];
  Object.values(os.networkInterfaces()).forEach(list => (list || []).forEach(n => { if (n.family === 'IPv4' && !n.internal) ips.push(n.address); }));
  console.log('\n  🎄  Holiday Trivia Showdown is live\n');
  console.log('  On this computer:   http://localhost:' + PORT);
  ips.forEach(ip => console.log('  Share with players: http://' + ip + ':' + PORT));
  console.log('\n  Host PIN: ' + HOST_PIN + '   (change with HOST_PIN=xxxx node server.js)');
  console.log('  Saved game state:  ' + STATE_FILE + '\n');
});
