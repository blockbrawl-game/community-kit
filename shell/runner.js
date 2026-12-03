// The local runner (docs/local-play.md): plays a match with no server, on this device. The mode's server script runs
// on the kit's prelude with the match host (runner-host.js), exactly as the game server runs it, and the shell talks
// to it like any other transport.
//
// The server script is untrusted code, so it never runs on the host page: the runner puts it into a hidden sandboxed
// frame (an opaque origin: no cookies, no storage of the page) whose policy allows no network, and runs it in a worker
// there, which inherits the frame's policy. Where a worker cannot start in such a frame, the script runs in the frame
// itself. Either way nothing it produces leaves the device, and a result is the device's word: the host must not treat
// it as verified.

const RUNNER_CSP = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:";

// The frame's own script: boots the worker (or the script inline) and relays messages. Wrapped as { bbRunner: ... }.
const FRAME_SCRIPT = `(function () {
  var worker = null;
  var inline = null;
  var opened = false;
  function up(data) {
    if (data && data.type === 'open') opened = true;
    parent.postMessage({ bbRunner: data }, '*');
  }
  function runInline(source, start) {
    var scope = { onmessage: null, postMessage: up };
    var script = document.createElement('script');
    script.textContent = source + '\\n;BBLocalHost.listen(globalThis.__bbRunnerScope);';
    globalThis.__bbRunnerScope = scope;
    document.head.appendChild(script);
    inline = scope;
    if (scope.onmessage) scope.onmessage({ data: start });
  }
  function boot(source, start) {
    try {
      var url = URL.createObjectURL(new Blob([source + '\\n;BBLocalHost.listen(self);'], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = function (event) { up(event.data); };
      worker.onerror = function (event) {
        event.preventDefault();
        if (opened) { up({ type: 'message', message: { kind: 'aborted', reason: 'The mode stopped: ' + event.message } }); return; }
        worker.terminate();
        worker = null;
        runInline(source, start);
      };
      worker.postMessage(start);
    } catch (error) {
      worker = null;
      runInline(source, start);
    }
  }
  addEventListener('message', function (event) {
    if (event.source !== parent || !event.data || !event.data.bbRunner) return;
    var data = event.data.bbRunner;
    if (data.type === 'boot') boot(data.source, data.start);
    else if (worker) worker.postMessage(data);
    else if (inline && inline.onmessage) inline.onmessage({ data: data });
  });
  up({ type: 'ready' });
})();`;

/**
 * A transport for createShell that runs the match here.
 *
 * @param {object} options
 * @param {string} options.serverScript the mode's built server bundle (dist/server.bundle.js)
 * @param {string} options.host shell/runner-host.js, as text
 * @param {string} options.prelude runtime/prelude.js, as text
 * @param {string} options.modeId
 * @param {string} options.version
 * @param {{ id: string, name: string, isBot: boolean }} options.you the one player
 * @param {number} [options.seed] the match's random seed; a new one each game when left out
 * @param {HTMLElement} [options.parent] where the hidden frame goes (document.body)
 */
export function localRunner({ serverScript, host, prelude, modeId, version, you, seed, parent }) {
  let frame = null;
  let onWindowMessage = null;

  const transport = {
    onMessage: null,
    onOpen: null,
    onClose: null,

    connect() {
      if (frame) return;
      const current = document.createElement('iframe');
      frame = current;
      current.setAttribute('sandbox', 'allow-scripts');
      current.setAttribute('referrerpolicy', 'no-referrer');
      current.setAttribute('aria-hidden', 'true');
      current.style.display = 'none';
      current.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${RUNNER_CSP}"><script>${FRAME_SCRIPT}</script>`;
      onWindowMessage = (event) => {
        if (frame !== current || event.source !== current.contentWindow || !event.data?.bbRunner) return;
        const data = event.data.bbRunner;
        if (data.type === 'ready') {
          current.contentWindow.postMessage({
            bbRunner: {
              type: 'boot',
              source: `${host}\n;\n${prelude}\n;\n${serverScript}\n`,
              start: {
                type: 'start',
                you: you.id,
                players: [you],
                seed: seed ?? Math.floor(Math.random() * 0x7fffffff),
                info: { modeId, version },
              },
            },
          }, '*');
        } else if (data.type === 'open') transport.onOpen?.();
        else if (data.type === 'message') transport.onMessage?.(data.message);
      };
      window.addEventListener('message', onWindowMessage);
      (parent ?? document.body).appendChild(current);
    },

    close() {
      const current = frame;
      frame = null;
      if (!current) return;
      window.removeEventListener('message', onWindowMessage);
      current.remove();
      transport.onClose?.();
    },

    /** The game ends here: nothing is kept or reported. */
    async leave() {
      transport.close();
    },

    send(message) {
      frame?.contentWindow?.postMessage({ bbRunner: { type: 'send', message } }, '*');
    },
  };
  return transport;
}
