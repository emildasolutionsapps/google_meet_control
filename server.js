const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = 8080;
let state = { muted: false, cameraOff: false };

function getLocalIP() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      const isIPv4 = net.family === 'IPv4' || net.family === 4;
      if (isIPv4 && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function log(message) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${message}`);
}

/**
 * Send keystrokes to the foreground window via PowerShell SendKeys.
 * Uses spawn (not exec) so cmd.exe does not interpret ^ as an escape.
 */
function sendKeystroke(keys, callback) {
  const script = `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${keys}')`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true,
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });
  child.on('error', (err) => {
    callback(err);
  });
  child.on('close', (code) => {
    if (code !== 0) {
      callback(new Error(stderr.trim() || `powershell exited with code ${code}`));
      return;
    }
    callback(null);
  });
}

function readBody(req, callback) {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    callback(null, Buffer.concat(chunks).toString('utf8'));
  });
  req.on('error', (err) => {
    callback(err);
  });
}

function sendJson(res, status, obj) {
  setCorsHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.writeHead(status);
  res.end(JSON.stringify(obj));
}

function sendPublicFile(res, relativeName) {
  const filePath = path.join(__dirname, 'public', relativeName);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    setCorsHeaders(res);
    const ext = path.extname(relativeName);
    if (ext === '.webmanifest') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    } else if (ext === '.js') {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    } else {
      res.setHeader('Content-Type', 'application/octet-stream');
    }
    res.writeHead(200);
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  setCorsHeaders(res);

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && (pathname === '/manifest.webmanifest' || pathname === '/sw.js')) {
    const map = { '/manifest.webmanifest': 'manifest.webmanifest', '/sw.js': 'sw.js' };
    sendPublicFile(res, map[pathname]);
    return;
  }

  if (req.method === 'GET' && pathname === '/') {
    log('GET /');
    const filePath = path.join(__dirname, 'public', 'index.html');
    fs.readFile(filePath, (err, data) => {
      if (err) {
        log(`GET / — failed to read index.html: ${err.message}`);
        res.writeHead(500);
        res.end('Server error');
        return;
      }
      setCorsHeaders(res);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.writeHead(200);
      res.end(data);
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/state') {
    readBody(req, (err, raw) => {
      if (err) {
        sendJson(res, 400, { error: 'bad request' });
        return;
      }
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch (e) {
        sendJson(res, 400, { error: 'invalid json' });
        return;
      }
      if (typeof body.muted !== 'boolean' || typeof body.cameraOff !== 'boolean') {
        sendJson(res, 400, { error: 'invalid body' });
        return;
      }
      state = { muted: body.muted, cameraOff: body.cameraOff };
      log(`[extension] state update → muted: ${state.muted}, cameraOff: ${state.cameraOff}`);
      sendJson(res, 200, { ok: true });
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/state') {
    sendJson(res, 200, { ...state });
    return;
  }

  if (req.method === 'POST' && pathname === '/mute') {
    readBody(req, (err) => {
      if (err) {
        log(`POST /mute — read error: ${err.message}`);
        sendJson(res, 500, { error: 'keystroke failed' });
        return;
      }
      log('POST /mute — sending Ctrl+D');
      sendKeystroke('^d', (keErr) => {
        if (keErr) {
          log(`POST /mute — keystroke failed: ${keErr.message}`);
          sendJson(res, 500, { error: 'keystroke failed' });
          return;
        }
        state = { ...state, muted: !state.muted };
        log(`POST /mute — ok, state: ${JSON.stringify(state)}`);
        sendJson(res, 200, { ...state });
      });
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/camera') {
    readBody(req, (err) => {
      if (err) {
        log(`POST /camera — read error: ${err.message}`);
        sendJson(res, 500, { error: 'keystroke failed' });
        return;
      }
      log('POST /camera — sending Ctrl+E');
      sendKeystroke('^e', (keErr) => {
        if (keErr) {
          log(`POST /camera — keystroke failed: ${keErr.message}`);
          sendJson(res, 500, { error: 'keystroke failed' });
          return;
        }
        state = { ...state, cameraOff: !state.cameraOff };
        log(`POST /camera — ok, state: ${JSON.stringify(state)}`);
        sendJson(res, 200, { ...state });
      });
    });
    return;
  }

  setCorsHeaders(res);
  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  const ip = getLocalIP();
  console.log('');
  console.log('MeetControl running!');
  console.log(`  Local:   http://127.0.0.1:${PORT}`);
  console.log(`  Network: http://${ip}:${PORT}`);
  console.log('');
  console.log('Open the Network URL on your phone (same Wi-Fi).');
  console.log('Keep the Google Meet Chrome tab focused on the laptop for hotkeys.');
  console.log('');
});
