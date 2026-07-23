import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const port = Number(process.env.PORT || 4173);

const mime = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.svg': 'image/svg+xml'
});

if (!existsSync(resolve(root, 'index.html'))) {
  console.error('The prebuilt dist/index.html file is missing. Extract the complete release ZIP and try again.');
  process.exit(1);
}

const server = http.createServer((request, response) => {
  try {
    const rawPath = decodeURIComponent((request.url || '/').split('?')[0]);
    const relative = rawPath === '/' ? 'index.html' : normalize(rawPath).replace(/^[/\\]+/, '');
    const filePath = resolve(root, relative);
    if (!filePath.startsWith(root) || !existsSync(filePath) || !statSync(filePath).isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, {
      'Content-Type': mime[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(filePath).pipe(response);
  } catch (error) {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(`Server error: ${error instanceof Error ? error.message : String(error)}`);
  }
});

server.on('error', (error) => {
  console.error(`Could not start AstroNeko on port ${port}:`, error.message);
  process.exit(1);
});

server.listen(port, '127.0.0.1', () => {
  console.log('');
  console.log('AstroNeko 4.0.0 is ready.');
  console.log(`Open http://localhost:${port}/ in your browser.`);
  console.log('Close this window or press Ctrl+C to stop the game server.');
  console.log('');
});
