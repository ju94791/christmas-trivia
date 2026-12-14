/*  Holiday Trivia Showdown — live game server (firewall-friendly: polling, GET-only API)
    Zero dependencies. Node.js 16+.  Env vars: PORT, HOST_PIN                      */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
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
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(STATE_FILE, JSON.stringify(state), () => {}), 150);
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, no-cache, must-revalidate', 'Pragma': 'no-cache' });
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
      res.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-store' });
      return res.end('window.TRIVIA_MODE="server";');   // answer key never sent to browsers
    }
    if (req.method === 'GET' && url.pathname === '/api/state') {
      const id = url.searchParams.get('id') || null;
      const host = hostTokens.has(url.searchParams.get('token') || '');
      return json(res, 200, E.view(state, { id, host }));
    }
    if (url.pathname === '/api/host-login') {
      const pin = req.method === 'POST' ? String((await readBody(req)).pin || '') : String(url.searchParams.get('pin') || '');
      if (pin !== HOST_PIN) return json(res, 403, { ok: false, error: 'That host PIN is not correct.' });
      const token = crypto.randomBytes(16).toString('hex');
      hostTokens.add(token);
      return json(res, 200, { ok: true, token });
    }
    if (url.pathname === '/api/act' || url.pathname === '/api/action') {
      const b = req.method === 'POST' ? await readBody(req) : JSON.parse(url.searchParams.get('d') || '{}');
      const a = b.action || {};
      const isHostAction = E.HOST_ACTIONS.indexOf(a.type) >= 0;
      if (isHostAction && !hostTokens.has(b.token)) return json(res, 403, { ok: false, error: 'Host access required. Please sign out and sign in as host again.' });
      if (!isHostAction && a.type !== 'join' && !(a.id && state.players[a.id])) return json(res, 401, { ok: false, error: 'Your session expired. Please join again.' });
      const r = E.apply(state, a);
      if (r.ok) persist();
      return json(res, r.ok ? 200 : 400, r);
    }
    if (url.pathname === '/health') return json(res, 200, { ok: true });
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (e) {
    json(res, 400, { ok: false, error: 'Bad request.' });
  }
});

server.listen(PORT, () => {
  console.log('Holiday Trivia Showdown running on port ' + PORT + ' | Host PIN set: ' + (process.env.HOST_PIN ? 'custom' : 'default 2026'));
});
