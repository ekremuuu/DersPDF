const { createReadStream, createWriteStream, promises: fs } = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { pipeline } = require('node:stream/promises');

const route = '/derspdf/books';
const bookRoute = /^\/derspdf\/books\/([a-f0-9-]{36})$/;
const shareFile = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(?:pdf|part)$/;
const shareLifetime = 60 * 60 * 1000;
const cleanupInterval = 60 * 1000;

async function cleanExpiredShares(directory) {
  const cutoff = Date.now() - shareLifetime;
  const files = await fs.readdir(directory, { withFileTypes: true });
  for (const file of files) {
    if (!file.isFile() || !shareFile.test(file.name)) continue;
    const pdf = path.join(directory, file.name);
    try {
      if ((await fs.stat(pdf)).mtimeMs <= cutoff) await fs.rm(pdf, { force: true });
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('DersPDF QR dosyası temizlenemedi:', error.code);
    }
  }
}

module.exports = function localShare(next, directory) {
  const cleanup = () => cleanExpiredShares(directory).catch(error => {
    if (error.code !== 'ENOENT') console.warn('DersPDF QR paylaşım dizini temizlenemedi:', error.code);
  });
  cleanup();
  setInterval(cleanup, cleanupInterval).unref();

  return async (request, response, ...args) => {
    const pathname = (request.url || '').split('?')[0];
    const book = bookRoute.exec(pathname);
    if (pathname !== route && !book) return next(request, response, ...args);

    response.setHeader('Cache-Control', 'no-store');
    try {
      if (request.method === 'POST' && pathname === route && request.headers['content-type'] === 'application/pdf') {
        const id = randomUUID();
        const partial = path.join(directory, id + '.part');
        let valid;
        await fs.mkdir(directory, { recursive: true });
        try {
          await pipeline(request, createWriteStream(partial, { flags: 'wx' }));
          const file = await fs.open(partial, 'r');
          const prefix = Buffer.alloc(1024);
          try {
            const { bytesRead } = await file.read(prefix);
            valid=prefix.subarray(0, bytesRead).includes('%PDF-');
          } finally {
            await file.close();
          }
          if (valid) await fs.rename(partial, path.join(directory, id + '.pdf'));
        } finally {
          await fs.rm(partial, { force: true });
        }
        if (!valid) return response.writeHead(415).end();
        return response.writeHead(201, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id }));
      }

      if (request.method === 'GET' && book) {
        const pdf = path.join(directory, book[1] + '.pdf');
        const { size, mtimeMs } = await fs.stat(pdf);
        if (mtimeMs <= Date.now() - shareLifetime) return response.writeHead(404).end();
        const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
        const start = range ? Number(range[1]) : 0;
        const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (start > end) {
          return response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
        }
        response.setHeader('Accept-Ranges', 'bytes');
        if (range) response.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        response.writeHead(range ? 206 : 200, { 'Content-Type': 'application/pdf', 'Content-Length': end - start + 1 });
        await pipeline(createReadStream(pdf, { start, end }), response);
        return;
      }
      response.writeHead(404).end();
    } catch (error) {
      if (response.destroyed) return;
      if (response.headersSent) response.destroy();
      else response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  };
};
