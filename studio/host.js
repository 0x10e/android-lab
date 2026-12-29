'use strict';
/*
 * Small HTTP pieces shared by the site (server.js) and the VS Code extension, which shows the same
 * studio inside a panel. Everything listens on 127.0.0.1 only.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');

const MIME = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon'
};

/** Only the page itself may call the API: blocks other websites (CSRF) and DNS rebinding. */
function isTrustedRequest(req, port) {
    const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
    if (!hosts.includes(String(req.headers.host || '').toLowerCase())) return false;
    const origin = req.headers.origin;
    if (origin && !hosts.some(h => origin === `http://${h}`)) return false;
    const site = req.headers['sec-fetch-site'];
    if (site && !['same-origin', 'none'].includes(site)) return false;
    return req.method !== 'POST' || /^application\/json\b/.test(req.headers['content-type'] || '');
}

function serveFile(res, publicDir, rel) {
    const file = path.normalize(path.join(publicDir, rel));
    if (!file.startsWith(publicDir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
}

/**
 * Serves the studio for the VS Code extension on a free port. The port changes every time, so the
 * browser storage cannot keep the preferences; `store` ({ get(), set(object) }) does it instead.
 * The page address carries a secret, so no website can put the studio into a frame.
 */
function startHost({ publicDir, api, store }) {
    const secret = crypto.randomBytes(16).toString('hex');
    let port = 0;
    const server = http.createServer(async (req, res) => {
        try {
            const url = new URL(req.url, 'http://localhost');
            if (url.pathname === '/studio') {
                if (url.searchParams.get('k') !== secret) { res.writeHead(403); res.end(); return; }
                const saved = JSON.stringify(store.get() || {}).replace(/</g, '\\u003c');
                const html = fs.readFileSync(path.join(publicDir, 'studio.html'), 'utf8').replace('<script src="studio/xml.js">', () => `<script>window.STUDIO_STORE = ${saved};</script>\n  <script src="studio/xml.js">`);
                res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
                res.end(html);
                return;
            }
            if (url.pathname.startsWith('/api/')) {
                if (!isTrustedRequest(req, port)) { res.writeHead(403); res.end(); return; }
                if (url.pathname === '/api/host/prefs' && req.method === 'POST') {
                    let body = '';
                    req.setEncoding('utf8');
                    for await (const chunk of req) { body += chunk; if (body.length > 2e6) { req.destroy(); return; } }
                    const data = JSON.parse(body);
                    if (data && typeof data === 'object' && !Array.isArray(data)) store.set(data);
                    res.writeHead(200, { 'Content-Type': MIME['.json'] });
                    res.end('{}');
                    return;
                }
                if (await api.handle(req, res)) return;
            }
            serveFile(res, publicDir, url.pathname.replace(/^\/+/, ''));
        } catch (err) {
            if (!res.headersSent) res.writeHead(400);
            res.end();
        }
    });
    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
            port = server.address().port;
            resolve({
                port, origin: `http://127.0.0.1:${port}`,
                url: (params = {}, hash = '') => `http://127.0.0.1:${port}/studio?${new URLSearchParams({ ...params, k: secret })}${hash ? '#' + hash : ''}`,
                dispose: () => { server.close(); server.closeAllConnections(); }
            });
        });
    });
}

module.exports = { MIME, isTrustedRequest, serveFile, startHost };
