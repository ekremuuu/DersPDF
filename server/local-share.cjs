const { createReadStream, createWriteStream, promises: fs } = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { pipeline } = require('node:stream/promises');

const route = '/derspdf/books';
const bookRoute = /^\/derspdf\/books\/([a-f0-9-]{36})$/;
const shareFile = /^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.(?:qr\.pdf|pdf|part)$/;
const lifetime = 15000;

module.exports = function localShare(next, directory) {
  const sessions = new Map();
  const report = error => {
    if (error.code !== 'ENOENT') console.warn('DersPDF QR temizleme hatası:', error.code);
  };

  async function revoke(session) {
    sessions.delete(session.id);
    clearTimeout(session.timer);
    session.controller.abort();
    if (session.started) await fs.rm(session.pdf, { force: true }).catch(report);
  }

  function renew(session) {
    clearTimeout(session.timer);
    session.until = Date.now() + lifetime;
    session.timer = setTimeout(() => revoke(session), lifetime);
    session.timer.unref();
  }

  // Only this relay's temporary files. A restarted process has no live sessions.
  async function sweep(startup) {
    const files = await fs.readdir(directory, { withFileTypes: true });
    for (const file of files) {
      const match = shareFile.exec(file.name);
      if (!file.isFile() || !match || sessions.has(match[1])) continue;
      const target = path.join(directory, file.name);
      try {
        if ((startup && file.name.endsWith('.qr.pdf')) || (await fs.stat(target)).mtimeMs <= Date.now() - lifetime)
          await fs.rm(target, { force: true });
      } catch (error) { report(error); }
    }
  }
  sweep(true).catch(report);
  setInterval(() => sweep(false).catch(report), 15000).unref();

  return async (request, response, ...args) => {
    const pathname = (request.url || '').split('?')[0];
    const book = bookRoute.exec(pathname);
    if (pathname !== route && !book) return next(request, response, ...args);
    response.setHeader('Cache-Control', 'no-store');
    const endWith = status => response.writeHead(status).end();
    try {
      if (request.method === 'POST' && pathname === route && request.headers['x-derspdf-session'] === '1') {
        const id = randomUUID(), token = randomUUID();
        const session = { id, token, controller: new AbortController(), pdf: path.join(directory, id + '.qr.pdf') };
        sessions.set(id, session);
        renew(session);
        return response.writeHead(201, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id, token }));
      }

      const session = book && sessions.get(book[1]);
      if (!session || session.until <= Date.now()) return endWith(404);
      const { pdf, controller: { signal } } = session;

      if (request.method !== 'GET') {
        // The QR contains only the download ID, never the sender's management token.
        if (request.headers['x-derspdf-token'] !== session.token) return endWith(404);
        if (request.method === 'DELETE') {
          await revoke(session);
          return endWith(204);
        }
        if (request.method === 'POST') {
          renew(session);
          return endWith(204);
        }
        if (request.method !== 'PUT' || session.started) return endWith(409);
        if (request.headers['content-type'] !== 'application/pdf') return endWith(415);
        session.started = true;
        try {
          await fs.mkdir(directory, { recursive: true });
          if (signal.aborted) return endWith(404);
          await pipeline(request, createWriteStream(pdf, { flags: 'wx' }), { signal });
          const file = await fs.open(pdf, 'r');
          const prefix = Buffer.alloc(1024);
          let valid;
          try {
            const { bytesRead } = await file.read(prefix);
            valid = prefix.subarray(0, bytesRead).includes('%PDF-');
          } finally { await file.close(); }
          if (!valid || signal.aborted) return endWith(valid ? 404 : 415);
          session.ready = true;
          return endWith(201);
        } finally {
          if (!session.ready) await revoke(session);
        }
      }

      if (!session.ready) return endWith(404);
      const { size } = await fs.stat(pdf);
      if (signal.aborted) return endWith(404);
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
      const start = range ? Number(range[1]) : 0;
      const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end) return response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
      response.setHeader('Accept-Ranges', 'bytes');
      if (range) response.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      response.writeHead(range ? 206 : 200, { 'Content-Type': 'application/pdf', 'Content-Length': end - start + 1 });
      await pipeline(createReadStream(pdf, { start, end }), response, { signal });
    } catch (error) {
      if (response.destroyed) return;
      if (response.headersSent) response.destroy();
      else endWith(error.code === 'ENOENT' ? 404 : 500);
    }
  };
};
