// `brawl-modes dev <mode> --local`: plays a one-player mode the way the game plays it with no connection
// (docs/local-play.md). The page runs the match itself, with the kit's local runner (shell/runner.js): the dev server
// only serves files, rebuilt on every request so a reload picks up edits.
import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { bundleClient, bundleServer, communityRoot, loadMode } from './build.js';
import { hostSupplies, loadPackOption } from './host.js';

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mode dev kit (local)</title>
<style>
  html, body { height: 100%; margin: 0; background: #14161c; color: #e8eaf0; font: 13px/1.4 system-ui, sans-serif; display: flex; flex-direction: column; }
  header { display: flex; gap: 12px; align-items: center; padding: 8px 12px; border-bottom: 1px solid #2a2f39; }
  header b { flex: 1; }
  button { font: inherit; color: inherit; background: #1e222b; border: 1px solid #2a2f39; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
  iframe#mode { flex: 1; width: min(100%, 420px); margin: 0 auto; border: 0; }
</style>
</head>
<body>
<header><b id="title"></b><span id="status">loading</span><button id="reload">Restart</button></header>
<iframe id="mode" title="Mode client"></iframe>
<script type="module">
import { createShell } from '/shell/shell.js';
import { localRunner } from '/shell/runner.js';

const text = async (url) => {
  const response = await fetch(url);
  const body = await response.text();
  if (!response.ok) { status.textContent = url + ': ' + body; throw new Error(body); }
  return body;
};
const status = document.getElementById('status');
const info = JSON.parse(await text('/api/info'));
document.getElementById('title').textContent = info.manifest.name + ' ' + info.manifest.version + ' (local)';
const modeHtml = await text('/api/client');
const { vendors, pack } = JSON.parse(await text('/api/vendors'));
const [serverScript, host, prelude] = await Promise.all([text('/api/server'), text('/shell/runner-host.js'), text('/runtime/prelude.js')]);

const transport = localRunner({
  serverScript, host, prelude,
  modeId: info.manifest.id, version: info.manifest.version,
  you: { id: 'p1', name: 'Player 1', isBot: false },
});
createShell({
  frame: document.getElementById('mode'),
  modeHtml, vendors, pack, transport,
  onEvent(event, detail) {
    if (event === 'open') status.textContent = 'running on this page';
    if (event === 'result') status.textContent = 'result: ' + JSON.stringify(detail?.result ?? detail);
    if (event === 'aborted') status.textContent = 'aborted: ' + detail?.reason;
    if (event === 'exit') status.textContent = 'the mode asked to exit';
    if (event === 'blocked') status.textContent = 'blocked: ' + detail?.reason;
  },
});
document.getElementById('reload').addEventListener('click', () => location.reload());
</script>
</body>
</html>`;

export async function startLocalDevServer({ modeName, port = 5173, pack }) {
  const mode = await loadMode(modeName);
  if (mode.manifest.players.min !== 1) {
    throw new Error(`--local plays one player on this device; ${mode.manifest.id} needs at least ${mode.manifest.players.min}.`);
  }
  const packText = loadPackOption(pack);
  let lastClient = null;

  const server = http.createServer(async (req, res) => {
    const route = new URL(req.url, `http://${req.headers.host}`).pathname;
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(body);
    };
    const file = async (root, relative, type) => {
      const full = path.normalize(path.join(root, relative));
      if (!full.startsWith(root + path.sep)) return send(403, 'text/plain', 'Forbidden');
      try {
        return send(200, type, await readFile(full));
      } catch {
        return send(404, 'text/plain', 'Not found');
      }
    };

    try {
      if (route === '/') return send(200, 'text/html; charset=utf-8', PAGE);
      if (route === '/api/info') return send(200, 'application/json', JSON.stringify({ manifest: mode.manifest }));
      if (route === '/api/client') {
        lastClient = await bundleClient(mode);
        return send(200, 'text/plain; charset=utf-8', lastClient);
      }
      if (route === '/api/vendors') {
        const { vendors, pack: packJson } = hostSupplies(lastClient ?? await bundleClient(mode), packText);
        return send(200, 'application/json', JSON.stringify({ vendors, pack: packJson }));
      }
      if (route === '/api/server') return send(200, 'text/plain; charset=utf-8', await bundleServer(mode));
      if (route === '/runtime/prelude.js') return file(path.join(communityRoot, 'runtime'), 'prelude.js', 'text/plain; charset=utf-8');
      if (route.startsWith('/shell/')) return file(path.join(communityRoot, 'shell'), route.slice('/shell/'.length), 'text/javascript; charset=utf-8');
      return send(404, 'text/plain', 'Not found');
    } catch (error) {
      console.error(`[${route}] ${error.message}`);
      return send(500, 'text/plain; charset=utf-8', error.message);
    }
  });

  await new Promise((resolve) => server.listen(port, resolve));
  console.log(`${mode.manifest.name} ${mode.manifest.version} (local, one player on this page): http://localhost:${port}`);
}
