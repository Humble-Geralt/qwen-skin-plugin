#!/usr/bin/env node
/**
 * qwen-skin-plugin · Zero-Invasive Cross-Platform CDP Desktop Skin Daemon
 * -----------------------------------------------------------------------
 * Injects Qwen Skin Studio directly into the real Qianwen Desktop App
 * (macOS / Windows / Linux) over standard Chromium DevTools Protocol (CDP),
 * without touching a single file inside Qianwen.app / Qianwen.exe.
 *
 * Modes:
 *   node scripts/cdp-daemon.mjs --launch   Launch (or cleanly restart) Qianwen with CDP & stay resident
 *   node scripts/cdp-daemon.mjs --attach   Attach to an already running CDP-enabled Qianwen & stay resident
 *   node scripts/cdp-daemon.mjs --once     Inject once into running CDP Qianwen, verify live DOM, and exit
 *   node scripts/cdp-daemon.mjs --status   Check live CDP & DOM injection status without launching anything
 *
 * Options:
 *   --port=19222          CDP port (default: QW_SKIN_CDP_PORT || 19222)
 *   --asset-port=19223    Local asset server port (default: QW_SKIN_ASSET_PORT || 19223)
 *   --ext-dir=<path>      Path to built extension/ directory
 *   --no-restart          With --launch, do not quit an already running non-CDP Qianwen
 *   --json                Machine-readable JSON output (for --status / --once)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const HOME_DIR = os.homedir();
const SKIN_HOME = path.join(HOME_DIR, '.qianwen-skins');
const PID_FILE = path.join(SKIN_HOME, 'cdp-daemon.pid');
const STATE_FILE = path.join(SKIN_HOME, 'daemon-state.json');

const RUNTIME_SCRIPTS = [
  'src/storage.js',
  'src/tokenEngine.js',
  'src/skinPack.js',
  'src/customSkinStore.js',
  'src/engines/introEngine.js',
  'src/engines/ambientEngine.js',
  'src/backdropLayer.js',
  'src/settingsPanel.js',
  'src/settingsHook.js',
  'src/content.js'
];

const MIME_MAP = {
  '.json': 'application/json; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

/* ---------------- CLI Args ---------------- */

function parseArgs(argv) {
  const opts = {
    mode: 'attach',
    cdpPort: Number(process.env.QW_SKIN_CDP_PORT || 19222),
    assetPort: Number(process.env.QW_SKIN_ASSET_PORT || 19223),
    extDir: '',
    binPath: process.env.QW_SKIN_QIANWEN_BIN || '',
    noRestart: false,
    daemonize: false,
    purgeData: false,
    json: false
  };
  for (const arg of argv) {
    if (arg === '--launch') opts.mode = 'launch';
    else if (arg === '--attach') opts.mode = 'attach';
    else if (arg === '--once') opts.mode = 'once';
    else if (arg === '--status') opts.mode = 'status';
    else if (arg === '--teardown' || arg === '--uninstall') opts.mode = 'teardown';
    else if (arg === '--no-restart') opts.noRestart = true;
    else if (arg === '--daemonize') opts.daemonize = true;
    else if (arg === '--purge-data') opts.purgeData = true;
    else if (arg === '--json') opts.json = true;
    else if (arg.startsWith('--port=')) opts.cdpPort = Number(arg.slice(7)) || opts.cdpPort;
    else if (arg.startsWith('--asset-port=')) opts.assetPort = Number(arg.slice(13)) || opts.assetPort;
    else if (arg.startsWith('--ext-dir=')) opts.extDir = arg.slice(10);
    else if (arg.startsWith('--bin=')) opts.binPath = arg.slice(6);
  }
  if (!opts.extDir) {
    const installedExt = path.join(SKIN_HOME, 'extension');
    const repoExt = path.resolve(__dirname, '..', 'extension');
    opts.extDir = fs.existsSync(path.join(installedExt, 'manifest.json')) ? installedExt : repoExt;
  }
  return opts;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/* ---------------- HTTP JSON Helper ---------------- */

function httpGetJson(urlStr, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const req = http.get(urlStr, { timeout: timeoutMs }, res => {
      if (res.statusCode && res.statusCode >= 400) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error('HTTP timeout'));
    });
    req.on('error', reject);
  });
}

/* ---------------- Zero-Dep RFC 6455 WebSocket Client ---------------- */

function openRawWebSocket(wsUrl, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(wsUrl);
    const host = parsed.hostname || '127.0.0.1';
    const port = Number(parsed.port) || 80;
    const reqPath = `${parsed.pathname || '/'}${parsed.search || ''}`;
    const key = crypto.randomBytes(16).toString('base64');

    const socket = net.createConnection({ host, port });
    let settled = false;
    let upgraded = false;
    let recvBuf = Buffer.alloc(0);
    let fragOpcode = 0;
    let fragChunks = [];

    const handlers = {
      message: [],
      close: [],
      error: []
    };

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        socket.destroy();
        reject(new Error('WebSocket connect timeout'));
      }
    }, timeoutMs);

    function encodeFrame(opcode, payloadBuf) {
      const len = payloadBuf.length;
      const mask = crypto.randomBytes(4);
      let header;
      if (len < 126) {
        header = Buffer.alloc(2);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | len;
      } else if (len < 65536) {
        header = Buffer.alloc(4);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | 126;
        header.writeUInt16BE(len, 2);
      } else {
        header = Buffer.alloc(10);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | 127;
        header.writeBigUInt64BE(BigInt(len), 2);
      }
      const masked = Buffer.alloc(len);
      for (let i = 0; i < len; i++) {
        masked[i] = payloadBuf[i] ^ mask[i & 3];
      }
      return Buffer.concat([header, mask, masked]);
    }

    const client = {
      send(text) {
        if (socket.destroyed) return;
        socket.write(encodeFrame(0x1, Buffer.from(String(text), 'utf8')));
      },
      on(ev, fn) {
        if (handlers[ev]) handlers[ev].push(fn);
      },
      close() {
        try {
          if (!socket.destroyed) {
            socket.write(encodeFrame(0x8, Buffer.alloc(0)));
            socket.end();
          }
        } catch (_) {
          socket.destroy();
        }
      }
    };

    function drainFrames() {
      while (recvBuf.length >= 2) {
        const b0 = recvBuf[0];
        const b1 = recvBuf[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (recvBuf.length < 4) return;
          payloadLen = recvBuf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (recvBuf.length < 10) return;
          payloadLen = Number(recvBuf.readBigUInt64BE(2));
          offset = 10;
        }

        const maskLen = masked ? 4 : 0;
        if (recvBuf.length < offset + maskLen + payloadLen) return;

        let payload = recvBuf.subarray(offset + maskLen, offset + maskLen + payloadLen);
        if (masked) {
          const maskKey = recvBuf.subarray(offset, offset + 4);
          const unmasked = Buffer.alloc(payloadLen);
          for (let i = 0; i < payloadLen; i++) {
            unmasked[i] = payload[i] ^ maskKey[i & 3];
          }
          payload = unmasked;
        }
        recvBuf = recvBuf.subarray(offset + maskLen + payloadLen);

        if (opcode === 0x8) {
          client.close();
          return;
        }
        if (opcode === 0x9) {
          if (!socket.destroyed) socket.write(encodeFrame(0xA, payload));
          continue;
        }
        if (opcode === 0xA) continue;

        if (opcode === 0x0) {
          fragChunks.push(Buffer.from(payload));
          if (fin && fragOpcode === 0x1) {
            const text = Buffer.concat(fragChunks).toString('utf8');
            fragChunks = [];
            fragOpcode = 0;
            for (const fn of handlers.message) fn(text);
          }
        } else if (!fin) {
          fragOpcode = opcode;
          fragChunks = [Buffer.from(payload)];
        } else if (opcode === 0x1) {
          const text = Buffer.from(payload).toString('utf8');
          for (const fn of handlers.message) fn(text);
        }
      }
    }

    socket.on('connect', () => {
      const req = [
        `GET ${reqPath} HTTP/1.1`,
        `Host: ${host}:${port}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${key}`,
        'Sec-WebSocket-Version: 13',
        '',
        ''
      ].join('\r\n');
      socket.write(req);
    });

    socket.on('data', chunk => {
      recvBuf = Buffer.concat([recvBuf, chunk]);
      if (!upgraded) {
        const headerEnd = recvBuf.indexOf('\r\n\r\n');
        if (headerEnd === -1) return;
        const head = recvBuf.subarray(0, headerEnd).toString('utf8');
        recvBuf = recvBuf.subarray(headerEnd + 4);
        if (!/^HTTP\/1\.1 101\b/i.test(head)) {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            socket.destroy();
            reject(new Error(`WebSocket upgrade failed: ${head.split('\r\n')[0]}`));
          }
          return;
        }
        upgraded = true;
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(client);
        }
      }
      drainFrames();
    });

    socket.on('error', err => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      } else {
        for (const fn of handlers.error) fn(err);
      }
    });

    socket.on('close', () => {
      clearTimeout(timer);
      for (const fn of handlers.close) fn();
    });
  });
}

async function openCdpClient(wsUrl) {
  let rawWs;
  if (typeof globalThis.WebSocket === 'function') {
    rawWs = await new Promise((resolve, reject) => {
      const ws = new globalThis.WebSocket(wsUrl);
      const timer = setTimeout(() => {
        try { ws.close(); } catch (_) {}
        reject(new Error('Native WebSocket connect timeout'));
      }, 4000);
      const handlers = { message: [], close: [], error: [] };
      ws.onopen = () => {
        clearTimeout(timer);
        resolve({
          send: text => ws.send(text),
          on: (ev, fn) => { if (handlers[ev]) handlers[ev].push(fn); },
          close: () => { try { ws.close(); } catch (_) {} }
        });
      };
      ws.onmessage = ev => {
        const data = typeof ev.data === 'string' ? ev.data : String(ev.data);
        for (const fn of handlers.message) fn(data);
      };
      ws.onclose = () => { for (const fn of handlers.close) fn(); };
      ws.onerror = err => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error('WebSocket error'));
      };
    });
  } else {
    rawWs = await openRawWebSocket(wsUrl);
  }

  let seq = 1;
  const pending = new Map();
  const eventHandlers = [];
  const closeHandlers = [];
  let closed = false;

  rawWs.on('message', text => {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch (_) {
      return;
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject, timer } = pending.get(msg.id);
      clearTimeout(timer);
      pending.delete(msg.id);
      if (msg.error) {
        reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      } else {
        resolve(msg.result || {});
      }
    } else if (!msg.id && msg.method) {
      for (const fn of eventHandlers) {
        try {
          fn(msg.method, msg.params || {});
        } catch (_) {}
      }
    }
  });

  rawWs.on('close', () => {
    closed = true;
    for (const [, p] of pending) {
      clearTimeout(p.timer);
      p.reject(new Error('CDP socket closed'));
    }
    pending.clear();
    for (const fn of closeHandlers) {
      try { fn(); } catch (_) {}
    }
  });

  return {
    send(method, params = {}, timeoutMs = 10000) {
      if (closed) return Promise.reject(new Error('CDP socket closed'));
      return new Promise((resolve, reject) => {
        const id = seq++;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`CDP ${method} timed out`));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        rawWs.send(JSON.stringify({ id, method, params }));
      });
    },
    onEvent(fn) {
      if (typeof fn === 'function') eventHandlers.push(fn);
    },
    onClose(fn) {
      if (typeof fn === 'function') closeHandlers.push(fn);
    },
    isClosed: () => closed,
    close: () => {
      closed = true;
      rawWs.close();
    }
  };
}

/* ---------------- Asset Server + Runtime Bundle Builder ---------------- */

function startAssetServer(extDir, preferredPort) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'no-store');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      let rawPath = '/';
      try {
        rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
      } catch (_) {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }
      const rel = rawPath.replace(/^\/+/, '');
      const fullPath = path.resolve(extDir, rel);
      const resolvedRoot = path.resolve(extDir);

      if (!fullPath.startsWith(resolvedRoot + path.sep) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(fullPath).pipe(res);
    });

    server.on('error', err => {
      if (err && err.code === 'EADDRINUSE' && preferredPort !== 0) {
        server.listen(0, '127.0.0.1');
        return;
      }
      reject(err);
    });

    server.on('listening', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });

    server.listen(preferredPort, '127.0.0.1');
  });
}

function toDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_MAP[ext] || 'application/octet-stream';
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

export function buildInjectionBundle(extDir, assetBaseUrl = '') {
  const indexPath = path.join(extDir, 'skins', 'index.json');
  let catalog = null;
  if (fs.existsSync(indexPath)) {
    catalog = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  }

  // Inline ALL bundled skins' assets as deduplicated data URIs so switching between
  // all 6 skins + playing any Canvas 2D Sobel intro NEVER hits CORS/PNA/Mixed-Content
  // issues on strict https://www.qianwen.com pages, while keeping identical cutouts stored once!
  const assetPool = [];
  const hashToPoolIdx = new Map();
  const keyToPoolIdx = {};

  function registerInlinedAsset(relClean, absPath) {
    if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) return false;
    const buf = fs.readFileSync(absPath);
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    let idx = hashToPoolIdx.get(hash);
    if (idx === undefined) {
      const ext = path.extname(absPath).toLowerCase();
      const mime = MIME_MAP[ext] || 'application/octet-stream';
      idx = assetPool.length;
      assetPool.push(`data:${mime};base64,${buf.toString('base64')}`);
      hashToPoolIdx.set(hash, idx);
    }
    keyToPoolIdx[relClean] = idx;
    return true;
  }

  if (catalog && Array.isArray(catalog.skins)) {
    for (const skin of catalog.skins) {
      if (!skin || !skin.assets) continue;
      for (const key of ['wallpaper', 'introImage', 'mascotFullbody', 'mascotChibi', 'introPortrait']) {
        const rel = skin.assets[key];
        if (!rel || typeof rel !== 'string') continue;
        const clean = rel.replace(/^\.?\//, '');
        if (clean in keyToPoolIdx) continue;
        // For introPortrait: if mascotFullbody / mascotChibi is already present, reuse transparent cutout
        // when introPortrait is a large opaque fallback (> 700KB) so Sobel contour stays crisp & bundle stays lean.
        const abs = path.join(extDir, clean);
        if (key === 'introPortrait' && fs.existsSync(abs) && fs.statSync(abs).size > 700 * 1024) {
          const fallbackRel =
            (skin.intro && skin.intro.style === 'milktea' ? skin.assets.mascotChibi : skin.assets.mascotFullbody) ||
            skin.assets.mascotFullbody ||
            skin.assets.mascotChibi;
          if (fallbackRel) {
            const fbClean = fallbackRel.replace(/^\.?\//, '');
            if (fbClean in keyToPoolIdx) {
              keyToPoolIdx[clean] = keyToPoolIdx[fbClean];
              continue;
            }
          }
        }
        registerInlinedAsset(clean, abs);
      }
    }
  }

  const parts = [
    ';(function __QWEN_SKIN_CDP_BOOT__() {',
    '  "use strict";',
    '  if (globalThis.__QWEN_SKIN_RUNTIME__ || globalThis.__QWEN_SKIN_CDP_PENDING__) return;',
    '  function __qwCheckSurface__() {',
    '    try {',
    '      const proto = String(location.protocol || "").toLowerCase();',
    '      const host = String(location.hostname || "").toLowerCase();',
    '      const pathname = String(location.pathname || "");',
    '      const search = String(location.search || "");',
    '      if (search.includes("qw-skin=off")) return { ok: false, wait: false, isSettingsWin: false };',
    '      if (/^\\/desktop-pages\\/(launcher|sidebar)/i.test(pathname)) return { ok: false, wait: false, isSettingsWin: false };',
    '      const isSettingsWin = proto === "chrome:" && host === "qianwen-settings";',
    '      const isQianwenDomain = /(^|\\.)(qianwen\\.com|qianwenai\\.com|tongyi\\.aliyun\\.com|tongyi\\.com|qwen\\.ai)$/i.test(host);',
    '      const isQianwenRoot = !!(typeof document !== "undefined" && document.documentElement && document.documentElement.classList.contains("qwen-root"));',
    '      if (isQianwenDomain || isQianwenRoot || isSettingsWin) return { ok: true, wait: false, isSettingsWin };',
    '      const isNewtab = proto === "chrome:" && host === "newtab";',
    '      return { ok: false, wait: isNewtab, isSettingsWin: false };',
    '    } catch (_) {',
    '      return { ok: false, wait: false, isSettingsWin: false };',
    '    }',
    '  }',
    '  function __qwRunInject__(isSettingsWin) {',
    '    if (globalThis.__QWEN_SKIN_RUNTIME__) return;',
    '    globalThis.__QWEN_SKIN_CDP_PENDING__ = false;',
    '    if (isSettingsWin) globalThis.__QWEN_SKIN_SURFACE__ = "settings";',
    `    globalThis.__QWEN_SKIN_CDP_MODE__ = true;`,
    `    globalThis.__QWEN_SKIN_ASSET_BASE__ = ${JSON.stringify(assetBaseUrl)};`,
    `    globalThis.__QWEN_SKIN_CATALOG__ = ${JSON.stringify(catalog)};`,
    `    const __QW_POOL__ = ${JSON.stringify(assetPool)};`,
    `    const __QW_IDX__ = ${JSON.stringify(keyToPoolIdx)};`,
    '    const __QW_URIS__ = Object.create(null);',
    '    for (const k in __QW_IDX__) { __QW_URIS__[k] = __QW_POOL__[__QW_IDX__[k]]; }',
    '    globalThis.__QWEN_SKIN_DATA_URIS__ = __QW_URIS__;'
  ];

  for (const relScript of RUNTIME_SCRIPTS) {
    const absScript = path.join(extDir, relScript);
    if (!fs.existsSync(absScript)) {
      throw new Error(`Missing runtime script: ${absScript}`);
    }
    parts.push(`\n/* --- ${relScript} --- */\n${fs.readFileSync(absScript, 'utf8')}`);
  }

  parts.push(
    '  }',
    '  const __initCheck__ = __qwCheckSurface__();',
    '  if (__initCheck__.ok) {',
    '    __qwRunInject__(__initCheck__.isSettingsWin);',
    '  } else if (__initCheck__.wait && typeof document !== "undefined") {',
    '    // chrome://newtab/ on reload runs before HTML parses; wait briefly for qwen-root hydration',
    '    globalThis.__QWEN_SKIN_CDP_PENDING__ = true;',
    '    let __done__ = false;',
    '    let __obs__ = null;',
    '    let __obsAttachedRoot__ = false;',
    '    let __timer__ = 0;',
    '    const __tryNow__ = () => {',
    '      if (__done__) return;',
    '      if (__obs__ && !__obsAttachedRoot__ && document.documentElement) {',
    '        __obsAttachedRoot__ = true;',
    '        try { __obs__.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] }); } catch (_) {}',
    '      }',
    '      const c = __qwCheckSurface__();',
    '      if (c.ok) {',
    '        __done__ = true;',
    '        if (__obs__) { try { __obs__.disconnect(); } catch (_) {} }',
    '        if (__timer__) clearTimeout(__timer__);',
    '        __qwRunInject__(c.isSettingsWin);',
    '      }',
    '    };',
    '    document.addEventListener("DOMContentLoaded", __tryNow__, { once: true });',
    '    if (typeof MutationObserver === "function") {',
    '      __obs__ = new MutationObserver(__tryNow__);',
    '      if (document.documentElement) {',
    '        __obsAttachedRoot__ = true;',
    '        try { __obs__.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] }); } catch (_) {}',
    '      } else {',
    '        try { __obs__.observe(document, { childList: true }); } catch (_) {}',
    '      }',
    '    }',
    '    __timer__ = setTimeout(() => {',
    '      __tryNow__();',
    '      if (!__done__) {',
    '        __done__ = true;',
    '        globalThis.__QWEN_SKIN_CDP_PENDING__ = false;',
    '        if (__obs__) { try { __obs__.disconnect(); } catch (_) {} }',
    '      }',
    '    }, 4500);',
    '  }',
    '})();'
  );
  return parts.join('\n');
}

/* ---------------- Qianwen App Detection & Launch ---------------- */

function findWindowsQianwenFromRegistry() {
  const regKeys = [
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
  ];
  for (const rootKey of regKeys) {
    try {
      const out = execFileSync('reg', ['query', rootKey, '/s', '/f', 'Qianwen.exe', '/d'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 3000
      });
      const match = out.match(/([A-Za-z]:\\[^\r\n"]*?Qianwen\.exe)/i);
      if (match && match[1] && fs.existsSync(match[1])) {
        return match[1];
      }
    } catch (_) {}
  }
  return '';
}

function findQianwenBinary(customBin = '') {
  if (customBin && fs.existsSync(customBin)) {
    return customBin;
  }
  const plat = process.platform;
  if (plat === 'darwin') {
    const candidates = [
      '/Applications/Qianwen.app/Contents/MacOS/Qianwen',
      path.join(HOME_DIR, 'Applications', 'Qianwen.app', 'Contents', 'MacOS', 'Qianwen')
    ];
    return candidates.find(p => fs.existsSync(p)) || '';
  }
  if (plat === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(HOME_DIR, 'AppData', 'Local');
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const progFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const candidates = [
      path.join(localApp, 'Qianwen', 'Application', 'Qianwen.exe'),
      path.join(localApp, 'Qianwen', 'Qianwen.exe'),
      path.join(localApp, 'Programs', 'Qianwen', 'Qianwen.exe'),
      path.join(progFiles, 'Qianwen', 'Application', 'Qianwen.exe'),
      path.join(progFiles, 'Qianwen', 'Qianwen.exe'),
      path.join(progFilesX86, 'Qianwen', 'Application', 'Qianwen.exe'),
      path.join(progFilesX86, 'Qianwen', 'Qianwen.exe')
    ];
    return candidates.find(p => fs.existsSync(p)) || findWindowsQianwenFromRegistry();
  }
  const linuxCandidates = [
    '/opt/Qianwen/qianwen',
    '/opt/qianwen/qianwen',
    '/usr/bin/qianwen',
    '/usr/local/bin/qianwen',
    path.join(HOME_DIR, '.local', 'bin', 'qianwen')
  ];
  return linuxCandidates.find(p => fs.existsSync(p)) || '';
}

function isQianwenProcessRunning() {
  try {
    if (process.platform === 'darwin') {
      execFileSync('pgrep', ['-x', 'Qianwen'], { stdio: 'ignore' });
      return true;
    }
    if (process.platform === 'win32') {
      const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq Qianwen.exe', '/NH'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      });
      return /Qianwen\.exe/i.test(out);
    }
    // Linux: match exact executable names only (never `pgrep -f qianwen`, which matches cdp-daemon.mjs itself!)
    for (const procName of ['qianwen', 'Qianwen']) {
      try {
        execFileSync('pgrep', ['-x', procName], { stdio: 'ignore' });
        return true;
      } catch (_) {}
    }
    return false;
  } catch (_) {
    return false;
  }
}

async function quitQianwenGracefully() {
  try {
    if (process.platform === 'darwin') {
      execFileSync('osascript', ['-e', 'tell application "Qianwen" to quit'], { stdio: 'ignore', timeout: 3000 });
    } else if (process.platform === 'win32') {
      execFileSync('taskkill', ['/IM', 'Qianwen.exe'], { stdio: 'ignore', timeout: 4000 });
    } else {
      try { execFileSync('pkill', ['-TERM', '-x', 'qianwen'], { stdio: 'ignore' }); } catch (_) {}
      try { execFileSync('pkill', ['-TERM', '-x', 'Qianwen'], { stdio: 'ignore' }); } catch (_) {}
    }
  } catch (_) {
    // Ignore initial attempt error; we will poll and try safe fallback below
  }
  for (let i = 0; i < 14; i++) {
    await sleep(250);
    if (!isQianwenProcessRunning()) return true;
  }
  // Fallback when TCC blocks AppleScript on macOS or tray-minimize blocks graceful close on Windows
  try {
    if (process.platform === 'darwin') {
      execFileSync('pkill', ['-TERM', '-x', 'Qianwen'], { stdio: 'ignore' });
    } else if (process.platform === 'win32') {
      execFileSync('taskkill', ['/T', '/F', '/IM', 'Qianwen.exe'], { stdio: 'ignore', timeout: 4000 });
    }
  } catch (_) {}
  for (let i = 0; i < 14; i++) {
    await sleep(250);
    if (!isQianwenProcessRunning()) return true;
  }
  return !isQianwenProcessRunning();
}

function spawnQianwenWithCdp(binPath, cdpPort) {
  const child = spawn(binPath, [`--remote-debugging-port=${cdpPort}`], {
    detached: true,
    stdio: 'ignore'
  });
  child.unref();
  return child.pid;
}

/* ---------------- Target Matching & Verification ---------------- */

function isSettingsTarget(target) {
  if (!target) return false;
  const url = String(target.url || '');
  return /^chrome:\/\/qianwen-settings(\/|$|\?|#)/i.test(url);
}

/**
 * Critical signing-safety invariant:
 * Qianwen's native `chrome.quarkWirelessSecurityGuardPrivate.sign()` rejects requests
 * with `can not use with devtools` whenever ANY page-level CDP WebSocket is attached to
 * a main Qianwen WebContents (`DevToolsAgentHost::IsAttached`).
 * Therefore, we NEVER hold a persistent page-level CDP session on main Qianwen pages!
 * Only standalone `chrome://qianwen-settings/` windows (which never sign chat APIs) may
 * retain a resident session for live theme synchronization.
 */
export function shouldKeepPageSessionOpen(target, mode = 'attach') {
  return mode !== 'once' && isSettingsTarget(target);
}

function getUrlOrigin(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch (_) {
    return '';
  }
}

export function shouldReprobeOnTargetChange(prevInfo, nextInfo) {
  if (!prevInfo || !nextInfo) return false;
  const prevUrl = String(prevInfo.url || '');
  const nextUrl = String(nextInfo.url || '');
  const prevTitle = String(prevInfo.title || '').trim();
  const nextTitle = String(nextInfo.title || '').trim();

  // Identical url + title (e.g. attached flag toggled or /json/list re-poll): never re-probe!
  if (prevUrl === nextUrl && prevTitle === nextTitle) {
    return false;
  }

  // Origin change (e.g. chrome://newtab <-> https://www.qianwen.com, or external -> Qianwen)
  const prevOrigin = getUrlOrigin(prevUrl);
  const nextOrigin = getUrlOrigin(nextUrl);
  if (prevOrigin && nextOrigin && prevOrigin !== nextOrigin) {
    return true;
  }

  // URL explicitly returning to chrome://newtab from a different URL
  if (prevUrl !== nextUrl && /^chrome:\/\/newtab\/?$/i.test(nextUrl)) {
    return true;
  }

  // Genuine full-document reload / navigation transient titles (only when title actually changed)
  if (
    prevTitle !== nextTitle &&
    (
      !nextTitle ||
      /^(chrome:\/\/newtab\/?|新标签页|new tab|千问|about:blank|loading)$/i.test(nextTitle) ||
      /^https?:\/\//i.test(nextTitle) ||
      /^([a-z0-9-]+\.)*(qianwen\.com|qianwenai\.com|tongyi\.aliyun\.com|tongyi\.com|qwen\.ai)(\/|$)/i.test(nextTitle)
    )
  ) {
    return true;
  }

  return false;
}

function isCandidateTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '');
  if (url === 'chrome://newtab/' || url === 'chrome://newtab') return true;
  if (isSettingsTarget(target)) return true;
  if (/^https:\/\/([^/]*\.)?(qianwen\.com|qianwenai\.com|tongyi\.aliyun\.com|tongyi\.com|qwen\.ai)(\/|$)/i.test(url)) {
    if (/\/desktop-pages\/(launcher|sidebar)/i.test(url)) return false;
    return true;
  }
  return false;
}

const VERIFY_DOM_EXPR = `(() => {
  const html = document.documentElement;
  const rt = globalThis.__QWEN_SKIN_RUNTIME__;
  const st = rt && typeof rt.getSettings === 'function' ? rt.getSettings() : null;
  return {
    href: String(location.href || ''),
    title: String(document.title || ''),
    readyState: String(document.readyState || ''),
    surface: html ? (html.getAttribute('data-qw-surface') || (location.hostname === 'qianwen-settings' ? 'settings' : 'main')) : 'main',
    isQwenRoot: !!(html && html.classList.contains('qwen-root')),
    injected: !!rt,
    pending: !!globalThis.__QWEN_SKIN_CDP_PENDING__,
    cdpMode: !!globalThis.__QWEN_SKIN_CDP_MODE__,
    skinEnabled: st ? st.enabled !== false : true,
    skinId: (html && html.getAttribute('data-qw-skin')) || (st ? st.activeSkinId : null),
    ground: html ? html.getAttribute('data-qw-ground') : null,
    hasRuntimeStyle: !!document.getElementById('qw-skin-runtime-style'),
    hasBackdrop: !!document.getElementById('qw-skin-backdrop-host'),
    hasEntryButton: !!document.getElementById('qw-skin-entry-host'),
    hasIntroHost: !!document.getElementById('qw-skin-intro-host')
  };
})()`;

function isPageReadyForStatus(p) {
  if (!p || !p.injected || !p.hasEntryButton) return false;
  if (!p.skinEnabled || p.skinId === 'native') return true;
  return !!p.hasBackdrop;
}

function isEligibleProbedTarget(target, dom) {
  if (!dom) return false;
  const href = String(dom.href || target.url || '');
  if (href.includes('qw-skin=off')) return false;
  if (isSettingsTarget(target)) return true;
  if (dom.isQwenRoot) return true;
  return /^https:\/\/([^/]*\.)?(qianwen\.com|qianwenai\.com|tongyi\.aliyun\.com|tongyi\.com|qwen\.ai)(\/|$)/i.test(href) &&
    !/\/desktop-pages\/(launcher|sidebar)/i.test(href);
}

async function probeTarget(target) {
  const client = await openCdpClient(target.webSocketDebuggerUrl);
  try {
    const res = await client.send('Runtime.evaluate', {
      expression: VERIFY_DOM_EXPR,
      returnByValue: true
    }, 4000);
    return res?.result?.value || null;
  } finally {
    client.close();
  }
}

async function injectWithClient(client, target, bundleSource, keepSessionOpen = false) {
  // Enforce signing-safety invariant: never hold a persistent page WS on non-settings tabs
  const allowKeepOpen = !!keepSessionOpen && isSettingsTarget(target);
  if (allowKeepOpen) {
    await client.send('Page.enable', {}, 4000);
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: bundleSource }, 10000);
  }
  const evalRes = await client.send('Runtime.evaluate', {
    expression: bundleSource,
    returnByValue: false
  }, 10000);
  if (evalRes && evalRes.exceptionDetails) {
    throw new Error(evalRes.exceptionDetails.text || 'Injection runtime exception');
  }
  await sleep(220);
  let verify = await client.send('Runtime.evaluate', {
    expression: VERIFY_DOM_EXPR,
    returnByValue: true
  }, 4000);
  let status = verify?.result?.value || null;
  if (!status || !status.injected) {
    await sleep(260);
    verify = await client.send('Runtime.evaluate', {
      expression: VERIFY_DOM_EXPR,
      returnByValue: true
    }, 4000);
    status = verify?.result?.value || null;
  }
  if (!allowKeepOpen) {
    client.close();
    return { status, client: null };
  }
  return { status, client };
}

async function injectIntoTarget(target, bundleSource, keepSessionOpen = false) {
  const client = await openCdpClient(target.webSocketDebuggerUrl);
  try {
    return await injectWithClient(client, target, bundleSource, keepSessionOpen);
  } catch (err) {
    client.close();
    throw err;
  }
}

function writeDaemonState(state) {
  try {
    fs.mkdirSync(SKIN_HOME, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2));
  } catch (_) {}
}

function isPidOwnedByDaemon(pid) {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync(
        'powershell',
        ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2500 }
      );
      return /cdp-daemon\.mjs/i.test(out);
    }
    const out = execFileSync('ps', ['-p', String(pid), '-o', 'command='], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000
    });
    return /cdp-daemon\.mjs/i.test(out);
  } catch (_) {
    return false;
  }
}

function claimPidFile() {
  fs.mkdirSync(SKIN_HOME, { recursive: true });
  if (fs.existsSync(PID_FILE)) {
    const oldPid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
    if (oldPid && oldPid !== process.pid && isPidOwnedByDaemon(oldPid)) {
      try {
        process.kill(oldPid, 'SIGTERM');
      } catch (_) {}
    }
  }
  fs.writeFileSync(PID_FILE, String(process.pid));
}

function releasePidFile() {
  try {
    if (fs.existsSync(PID_FILE)) {
      const pid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
      if (pid === process.pid) fs.unlinkSync(PID_FILE);
    }
  } catch (_) {}
}

/* ---------------- Modes ---------------- */

async function runStatus(opts) {
  const result = {
    ok: false,
    cdpPort: opts.cdpPort,
    cdpReachable: false,
    qianwenRunning: isQianwenProcessRunning(),
    pages: []
  };
  try {
    const targets = await httpGetJson(`http://127.0.0.1:${opts.cdpPort}/json/list`, 2000);
    result.cdpReachable = true;
    const candidates = targets.filter(isCandidateTarget);
    for (const t of candidates) {
      try {
        const dom = await probeTarget(t);
        result.pages.push({ targetId: t.id, targetUrl: t.url, ...dom });
      } catch (err) {
        result.pages.push({ targetId: t.id, targetUrl: t.url, error: err.message });
      }
    }
    result.ok = result.pages.some(isPageReadyForStatus);
  } catch (err) {
    result.error = err.message;
  }

  if (opts.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else {
    console.log(result.ok
      ? `✓ 千问皮肤已实装生效（CDP :${opts.cdpPort}，${result.pages.filter(p => p.injected).length} 个千问页面已注入）`
      : `✗ 未检测到生效的千问皮肤（cdpReachable=${result.cdpReachable}, qianwenRunning=${result.qianwenRunning}）`);
    for (const p of result.pages) {
      console.log(`  - ${p.href || p.targetUrl} | injected=${p.injected} skin=${p.skinId} style=${p.hasRuntimeStyle} backdrop=${p.hasBackdrop} entry=${p.hasEntryButton}`);
    }
  }
  process.exit(result.ok ? 0 : 1);
}

async function runTeardown(opts) {
  const result = {
    ok: true,
    action: 'teardown',
    cdpPort: opts.cdpPort,
    purgeData: !!opts.purgeData,
    stoppedDaemon: false,
    cleanedPages: 0
  };

  // 1) Immediately tear down injected runtime, Shadow DOM hosts & optional local data in live Qianwen pages
  try {
    const targets = await httpGetJson(`http://127.0.0.1:${opts.cdpPort}/json/list`, 2000);
    const candidates = Array.isArray(targets) ? targets.filter(isCandidateTarget) : [];
    const teardownExpr = `(async () => {
      const purge = ${opts.purgeData ? 'true' : 'false'};
      try {
        const rt = globalThis.__QWEN_SKIN_RUNTIME__;
        if (rt && typeof rt.teardownFromPage === 'function') {
          await rt.teardownFromPage({ purgeData: purge, showNotice: false });
        } else {
          if (globalThis.__QWEN_SKIN_TOKEN_ENGINE__ && globalThis.__QWEN_SKIN_TOKEN_ENGINE__.clear) {
            globalThis.__QWEN_SKIN_TOKEN_ENGINE__.clear();
          }
          if (globalThis.__QWEN_SKIN_BACKDROP__ && globalThis.__QWEN_SKIN_BACKDROP__.disable) {
            globalThis.__QWEN_SKIN_BACKDROP__.disable();
          }
          if (globalThis.__QWEN_SKIN_SETTINGS_HOOK__ && globalThis.__QWEN_SKIN_SETTINGS_HOOK__.destroy) {
            globalThis.__QWEN_SKIN_SETTINGS_HOOK__.destroy();
          }
        }
      } catch (_) {}
      for (const id of [
        'qw-skin-runtime-style',
        'qw-skin-backdrop-host',
        'qw-skin-fx-host',
        'qw-skin-mascot-host',
        'qw-skin-entry-host',
        'qw-skin-settings-host',
        'qw-skin-intro-host',
        'qw-skin-toast-host'
      ]) {
        try {
          const el = document.getElementById(id);
          if (el && el.parentNode) el.parentNode.removeChild(el);
        } catch (_) {}
      }
      if (purge) {
        try {
          for (const k of ['qw-skin-settings-v1', 'qw-skin-custom-meta-v1', 'qw-skin-intro-daily-v1', 'qw-skin-entry-top-v1', 'qwSkinEntryBottomPx']) {
            localStorage.removeItem(k);
          }
        } catch (_) {}
        try {
          if (typeof indexedDB !== 'undefined' && indexedDB && typeof indexedDB.deleteDatabase === 'function') {
            indexedDB.deleteDatabase('qwSkinPackDB');
          }
        } catch (_) {}
      }
      try { delete globalThis.__QWEN_SKIN_RUNTIME__; } catch (_) { globalThis.__QWEN_SKIN_RUNTIME__ = undefined; }
      try { globalThis.__QWEN_SKIN_CDP_PENDING__ = false; } catch (_) {}
      return true;
    })()`;

    for (const t of candidates) {
      let client = null;
      try {
        client = await openCdpClient(t.webSocketDebuggerUrl);
        await client.send('Runtime.evaluate', {
          expression: teardownExpr,
          awaitPromise: true,
          returnByValue: true
        }, 4000);
        result.cleanedPages++;
      } catch (_) {
        // Ignore transient targets
      } finally {
        if (client) {
          try { client.close(); } catch (_) {}
        }
      }
    }
  } catch (_) {
    // CDP not reachable (Qianwen not running or not in CDP mode) — safe to proceed
  }

  // 2) Stop running background daemon cleanly (closes persistent CDP sessions so reloads stay 100% native)
  if (fs.existsSync(PID_FILE)) {
    try {
      const oldPid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
      if (oldPid && oldPid !== process.pid && isPidOwnedByDaemon(oldPid)) {
        try {
          process.kill(oldPid, 'SIGTERM');
          result.stoppedDaemon = true;
        } catch (_) {}
      }
      fs.rmSync(PID_FILE, { force: true });
    } catch (_) {}
  }
  try { fs.rmSync(STATE_FILE, { force: true }); } catch (_) {}

  if (opts.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else {
    console.log(
      `✓ 已实时卸除千问页面皮肤（清理 ${result.cleanedPages} 个活跃页面，后台守护${result.stoppedDaemon ? '已停止' : '未运行'}）`
    );
  }
  process.exit(0);
}

async function runResident(opts) {
  const { server, port: assetPort } = await startAssetServer(opts.extDir, opts.assetPort);
  const assetBaseUrl = `http://127.0.0.1:${assetPort}/`;
  const bundleSource = buildInjectionBundle(opts.extDir, assetBaseUrl);

  const cleanup = () => {
    releasePidFile();
    try { server.close(); } catch (_) {}
  };
  process.on('SIGINT', () => { cleanup(); process.exit(0); });
  process.on('SIGTERM', () => { cleanup(); process.exit(0); });

  if (opts.mode !== 'once') {
    claimPidFile();
  }

  // Launch mode: ensure Qianwen is running with --remote-debugging-port
  if (opts.mode === 'launch') {
    let cdpReady = false;
    try {
      await httpGetJson(`http://127.0.0.1:${opts.cdpPort}/json/version`, 1200);
      const existingTargets = await httpGetJson(`http://127.0.0.1:${opts.cdpPort}/json/list`, 1200);
      const hasQwenTarget = Array.isArray(existingTargets) && existingTargets.some(isCandidateTarget);
      if (hasQwenTarget || isQianwenProcessRunning()) {
        cdpReady = true;
      } else {
        cleanup();
        console.error(
          `✗ 端口 127.0.0.1:${opts.cdpPort} 已被其他浏览器/调试进程占用，请释放该端口或通过 --port=19223 指定新端口`
        );
        process.exit(1);
      }
    } catch (_) {}

    if (!cdpReady) {
      const qwBin = findQianwenBinary(opts.binPath);
      if (!qwBin) {
        cleanup();
        console.error('✗ 未找到千问桌面端可执行文件（Qianwen.app / Qianwen.exe），可通过环境变量 QW_SKIN_QIANWEN_BIN 指定路径');
        process.exit(1);
      }
      if (isQianwenProcessRunning() && !opts.noRestart) {
        if (!opts.json) console.log('✦ 检测到千问未开启换肤通道，正在平滑重启千问桌面端...');
        const exited = await quitQianwenGracefully();
        if (!exited) {
          cleanup();
          console.error('✗ 无法自动退出当前运行中的千问（可能被系统弹窗拦截或最小化驻留托盘）。请先手动完全退出千问（macOS 按 ⌘Q / Windows 右键托盘退出），再重新运行一键启动器。');
          process.exit(1);
        }
        await sleep(500);
      }
      if (!opts.json) console.log(`✦ 正在以零侵入换肤模式启动千问（CDP :${opts.cdpPort}）...`);
      spawnQianwenWithCdp(qwBin, opts.cdpPort);
    }
  }

  const injectedTargets = new Map();
  // ONLY chrome://qianwen-settings/ targets are ever stored in attachedClients!
  // Main Qianwen tabs MUST NEVER keep an open page-level CDP WS (breaks quarkWirelessSecurityGuardPrivate.sign).
  const attachedClients = new Map();
  const skippedTargets = new Map(); // targetId -> last skipped url (prevents 8MB/900ms storm on non-Qwen newtab)
  const lastTargetInfo = new Map(); // targetId -> { url, title }
  let browserClient = null;
  let wakeTimer = null;
  let wakeResolver = null;
  let lastSettingsSyncAt = 0;
  let hadConnection = false;
  let consecutiveMisses = 0;
  let onceAttempts = 0;

  function syncDaemonStateFile() {
    if (opts.mode === 'once') return;
    writeDaemonState({
      running: true,
      pid: process.pid,
      cdpPort: opts.cdpPort,
      assetPort,
      detachedMainPages: true,
      attachedSettingsClients: attachedClients.size,
      injectedPages: Array.from(injectedTargets.values())
    });
  }

  function wakeLoop(delayMs = 0) {
    if (wakeTimer) {
      clearTimeout(wakeTimer);
      wakeTimer = null;
    }
    if (delayMs > 0) {
      wakeTimer = setTimeout(() => {
        wakeTimer = null;
        if (wakeResolver) {
          const fn = wakeResolver;
          wakeResolver = null;
          fn();
        }
      }, delayMs);
      return;
    }
    if (wakeResolver) {
      const fn = wakeResolver;
      wakeResolver = null;
      fn();
    }
  }

  function waitWithWake(ms) {
    return new Promise(resolve => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        if (wakeResolver === done) wakeResolver = null;
        resolve();
      };
      const t = setTimeout(done, ms);
      wakeResolver = done;
    });
  }

  // Browser-level CDP monitor (ws://.../devtools/browser/<id> + Target.setDiscoverTargets):
  // Zero interference with page-level DevToolsAgentHost::IsAttached / native signing!
  async function ensureBrowserMonitor() {
    if (opts.mode === 'once') return;
    if (browserClient && !browserClient.isClosed()) return;
    let cli = null;
    try {
      const ver = await httpGetJson(`http://127.0.0.1:${opts.cdpPort}/json/version`, 1500);
      if (!ver || !ver.webSocketDebuggerUrl) return;
      cli = await openCdpClient(ver.webSocketDebuggerUrl);
      cli.onEvent((method, params) => {
        const info = params && params.targetInfo;
        if (method === 'Target.targetCreated' && info && info.type === 'page') {
          const id = info.targetId;
          if (!lastTargetInfo.has(id)) {
            lastTargetInfo.set(id, { url: info.url || '', title: info.title || '' });
          }
          if (!injectedTargets.has(id) && isCandidateTarget({ type: 'page', url: info.url, webSocketDebuggerUrl: 'ws://placeholder' })) {
            wakeLoop(140);
          }
        } else if (method === 'Target.targetInfoChanged' && info && info.type === 'page') {
          const id = info.targetId;
          const prev = lastTargetInfo.get(id);
          const next = { url: info.url || '', title: info.title || '' };
          lastTargetInfo.set(id, next);
          if (prev && prev.url === next.url && prev.title === next.title) {
            return;
          }
          if (injectedTargets.has(id) && !isSettingsTarget(next) && shouldReprobeOnTargetChange(prev, next)) {
            injectedTargets.delete(id);
            skippedTargets.delete(id);
            wakeLoop(240);
          } else if (!injectedTargets.has(id) && isCandidateTarget({ type: 'page', url: next.url, webSocketDebuggerUrl: 'ws://placeholder' })) {
            const skipRec = skippedTargets.get(id);
            if (!skipRec || !skipRec.permanent || skipRec.url !== next.url) {
              if (skipRec && skipRec.url !== next.url) skippedTargets.delete(id);
              wakeLoop(180);
            }
          }
        } else if (method === 'Target.targetDestroyed' && params && params.targetId) {
          const id = params.targetId;
          const hadState = injectedTargets.has(id) || attachedClients.has(id);
          lastTargetInfo.delete(id);
          injectedTargets.delete(id);
          skippedTargets.delete(id);
          const settingsCli = attachedClients.get(id);
          if (settingsCli) {
            try { settingsCli.close(); } catch (_) {}
            attachedClients.delete(id);
          }
          if (hadState) {
            syncDaemonStateFile();
          }
        }
      });
      cli.onClose(() => {
        if (browserClient === cli) browserClient = null;
      });
      await cli.send('Target.setDiscoverTargets', { discover: true }, 4000);
      browserClient = cli;
    } catch (_) {
      if (cli && cli !== browserClient) {
        try { cli.close(); } catch (_) {}
      }
      // Fall back cleanly to /json/list polling if browser WS is momentarily unavailable
    }
  }

  const READ_MAIN_STATE_EXPR = `(() => {
    const rt = globalThis.__QWEN_SKIN_RUNTIME__;
    if (!rt) return null;
    const s = rt.getSettings();
    const active = rt.getActiveSkin ? rt.getActiveSkin() : null;
    const safeActive = active && active.isCustom ? {
      schemaVersion: 1, id: active.id, name: active.name, baseGround: active.baseGround,
      isCustom: true, tokens: active.tokens, defaults: active.defaults
    } : null;
    return {
      focused: typeof document !== 'undefined' && (document.hasFocus() || document.visibilityState === 'visible'),
      settings: s,
      customActiveSkin: safeActive
    };
  })()`;

  // Ephemeral (<30ms) connect-read-close ONLY invoked on-demand when chrome://qianwen-settings/ is open!
  async function readMainSyncState(candidates) {
    let fallbackState = null;
    const mainCandidates = (candidates || []).filter(t => t && !isSettingsTarget(t) && injectedTargets.has(t.id));
    for (const target of mainCandidates) {
      let cli = null;
      try {
        cli = await openCdpClient(target.webSocketDebuggerUrl);
        const res = await cli.send('Runtime.evaluate', {
          expression: READ_MAIN_STATE_EXPR,
          returnByValue: true
        }, 2000);
        const val = res && res.result && res.result.value;
        if (val && val.settings) {
          if (val.focused) return { settings: val.settings, customActiveSkin: val.customActiveSkin };
          if (!fallbackState) fallbackState = { settings: val.settings, customActiveSkin: val.customActiveSkin };
        }
      } catch (_) {
        // Ignore transient read errors
      } finally {
        if (cli) {
          try { cli.close(); } catch (_) {}
        }
      }
    }
    return fallbackState;
  }

  async function syncSettingsToSettingsWindows(mainState) {
    if (!mainState || !mainState.settings) return;
    const serialized = JSON.stringify(mainState);
    const desiredSkin = mainState.settings.enabled === false ? 'native' : mainState.settings.activeSkinId;
    for (const [id, status] of injectedTargets.entries()) {
      if (!status || status.surface !== 'settings') continue;
      const cli = attachedClients.get(id);
      if (!cli || cli.isClosed()) continue;
      try {
        // Verify each settings window's actual applied state so reload never gets stuck on an older preamble
        await cli.send('Runtime.evaluate', {
          expression: `(() => {
            const rt = globalThis.__QWEN_SKIN_RUNTIME__;
            if (!rt || typeof rt.applyExternalSettings !== 'function') return;
            const __st = ${serialized};
            const cur = typeof rt.getSettings === 'function' ? rt.getSettings() : null;
            const curKey = cur ? JSON.stringify({ s: cur, active: (rt.getActiveSkin && rt.getActiveSkin()?.id) || null }) : '';
            const nextKey = JSON.stringify({ s: __st.settings, active: ${JSON.stringify(desiredSkin)} });
            if (globalThis.__QW_LAST_SETTINGS_SYNC__ !== ${JSON.stringify(serialized)} || curKey !== nextKey) {
              globalThis.__QW_LAST_SETTINGS_SYNC__ = ${JSON.stringify(serialized)};
              rt.applyExternalSettings(__st.settings, __st.customActiveSkin);
            }
          })()`,
          returnByValue: false
        }, 2500);
      } catch (_) {}
    }
  }

  const cleanupAll = () => {
    if (wakeTimer) {
      clearTimeout(wakeTimer);
      wakeTimer = null;
    }
    if (browserClient) {
      try { browserClient.close(); } catch (_) {}
      browserClient = null;
    }
    for (const c of attachedClients.values()) {
      try { c.close(); } catch (_) {}
    }
    attachedClients.clear();
    cleanup();
  };
  process.removeAllListeners('SIGINT');
  process.removeAllListeners('SIGTERM');
  process.on('SIGINT', () => { cleanupAll(); process.exit(0); });
  process.on('SIGTERM', () => { cleanupAll(); process.exit(0); });

  // Resident loop: browser-level Target.setDiscoverTargets + zero persistent page WS on main Qianwen tabs
  while (true) {
    let targets = null;
    try {
      targets = await httpGetJson(`http://127.0.0.1:${opts.cdpPort}/json/list`, 1800);
      hadConnection = true;
      consecutiveMisses = 0;
    } catch (_) {
      consecutiveMisses++;
      if (opts.mode === 'once' && consecutiveMisses >= 4) {
        cleanupAll();
        const out = { ok: false, error: `无法连接到千问 CDP 端口 127.0.0.1:${opts.cdpPort}` };
        if (opts.json) process.stdout.write(JSON.stringify(out, null, 2) + '\n');
        else console.error(`✗ ${out.error}`);
        process.exit(1);
      }
      // If Qianwen exited cleanly after we were attached, exit daemon cleanly too
      if (hadConnection && consecutiveMisses >= 7) {
        writeDaemonState({ running: false, reason: 'qianwen_exited', cdpPort: opts.cdpPort });
        cleanupAll();
        process.exit(0);
      }
      // Initial startup wait cap (45s)
      if (!hadConnection && consecutiveMisses >= 38) {
        cleanupAll();
        console.error(`✗ 等待千问 CDP 端口 127.0.0.1:${opts.cdpPort} 超时`);
        process.exit(1);
      }
      await sleep(1200);
      continue;
    }

    await ensureBrowserMonitor();

    const candidates = targets.filter(isCandidateTarget);
    const activeIds = new Set(candidates.map(t => t.id));

    // Seed / sync lastTargetInfo snapshot and detect any target change if browser WS missed an event
    for (const target of candidates) {
      const prev = lastTargetInfo.get(target.id);
      const next = { url: target.url || '', title: target.title || '' };
      if (prev && injectedTargets.has(target.id) && !isSettingsTarget(target) && shouldReprobeOnTargetChange(prev, next)) {
        injectedTargets.delete(target.id);
        skippedTargets.delete(target.id);
      }
      lastTargetInfo.set(target.id, next);
    }

    let removedStaleTargets = false;
    for (const oldId of injectedTargets.keys()) {
      const cli = attachedClients.get(oldId);
      if (!activeIds.has(oldId) || (cli && cli.isClosed())) {
        injectedTargets.delete(oldId);
        removedStaleTargets = true;
        if (cli) {
          try { cli.close(); } catch (_) {}
          attachedClients.delete(oldId);
        }
      }
    }
    if (removedStaleTargets) {
      syncDaemonStateFile();
    }

    for (const oldId of skippedTargets.keys()) {
      if (!activeIds.has(oldId)) skippedTargets.delete(oldId);
    }
    for (const oldId of lastTargetInfo.keys()) {
      if (!activeIds.has(oldId)) lastTargetInfo.delete(oldId);
    }

    for (const target of candidates) {
      if (injectedTargets.has(target.id)) continue;
      const skipRec = skippedTargets.get(target.id);
      if (skipRec && skipRec.url === target.url && skipRec.permanent) continue;
      let sharedCli = null;
      try {
        // Single short-lived socket for probe + inject (closes immediately on main pages!)
        sharedCli = await openCdpClient(target.webSocketDebuggerUrl);
        const preRes = await sharedCli.send('Runtime.evaluate', {
          expression: VERIFY_DOM_EXPR,
          returnByValue: true
        }, 4000);
        const preDom = preRes?.result?.value || null;

        if (!isEligibleProbedTarget(target, preDom)) {
          sharedCli.close();
          sharedCli = null;
          const href = String((preDom && preDom.href) || target.url || '');
          const isKillSwitch = href.includes('qw-skin=off');
          const prevMisses = skipRec && skipRec.url === target.url ? skipRec.misses : 0;
          const nextMisses = preDom && preDom.readyState === 'complete' ? prevMisses + 1 : prevMisses;
          skippedTargets.set(target.id, {
            url: target.url,
            misses: nextMisses,
            // Only permanently skip after page finishes loading & fails 5 consecutive probes (prevents cold-boot race)
            permanent: isKillSwitch || nextMisses >= 5
          });
          if (!isKillSwitch && preDom && preDom.readyState && preDom.readyState !== 'complete') {
            wakeLoop(280);
          }
          continue;
        }
        skippedTargets.delete(target.id);

        const keepOpen = shouldKeepPageSessionOpen(target, opts.mode);

        // If a main Qianwen page is ALREADY injected (e.g. daemon hot-restarted), record it & stay 100% detached!
        if (preDom && preDom.injected && !keepOpen) {
          sharedCli.close();
          sharedCli = null;
          injectedTargets.set(target.id, preDom);
          syncDaemonStateFile();
          continue;
        }

        // If a main page is still mid-reload (`loading` without qwen-root), wait briefly before sending 4 MB bundle
        if (!isSettingsTarget(target) && preDom && preDom.readyState === 'loading' && !preDom.isQwenRoot) {
          sharedCli.close();
          sharedCli = null;
          wakeLoop(260);
          continue;
        }

        let targetBundle = bundleSource;
        if (isSettingsTarget(target)) {
          const mainState = await readMainSyncState(candidates);
          lastSettingsSyncAt = Date.now();
          const preamble = mainState
            ? `globalThis.__QWEN_SKIN_SURFACE__ = "settings"; globalThis.__QWEN_SKIN_INITIAL_SETTINGS__ = ${JSON.stringify(mainState.settings)}; globalThis.__QWEN_SKIN_EXTERNAL_ACTIVE__ = ${JSON.stringify(mainState.customActiveSkin || null)};\n`
            : `globalThis.__QWEN_SKIN_SURFACE__ = "settings";\n`;
          targetBundle = preamble + bundleSource;
        }
        const { status, client } = await injectWithClient(sharedCli, target, targetBundle, keepOpen);
        sharedCli = null;
        if (status && status.injected) {
          injectedTargets.set(target.id, status);
          if (client && keepOpen) {
            attachedClients.set(target.id, client);
            const targetId = target.id;
            client.onClose(() => {
              if (attachedClients.get(targetId) === client) {
                attachedClients.delete(targetId);
                injectedTargets.delete(targetId);
                syncDaemonStateFile();
              }
            });
          } else if (client) {
            client.close();
          }
          if (!opts.json) {
            console.log(
              `✓ 已实装注入千问页面: ${status.href} | surface=${status.surface || 'main'} | skin=${status.skinId} | style=${status.hasRuntimeStyle} | backdrop=${status.hasBackdrop} | entry=${status.hasEntryButton}`
            );
          }
          syncDaemonStateFile();
        } else {
          if (client) client.close();
          // Never permanently blacklist an eligible Qianwen target on a transient mid-reload miss!
          const stillEligible = isEligibleProbedTarget(target, status);
          const prevMisses = skipRec && skipRec.url === target.url ? skipRec.misses : 0;
          const nextMisses = prevMisses + 1;
          if (stillEligible && nextMisses < 6) {
            skippedTargets.set(target.id, { url: target.url, misses: nextMisses, permanent: false });
            wakeLoop(320);
          } else {
            skippedTargets.set(target.id, { url: target.url, misses: nextMisses, permanent: !stillEligible });
          }
        }
      } catch (err) {
        if (sharedCli) {
          try { sharedCli.close(); } catch (_) {}
        }
        // Page might still be navigating; retry on next poll tick
        if (!opts.json && opts.mode === 'once') {
          console.error(`! 注入暂未就绪 (${target.url}): ${err.message}`);
        }
      }
    }

    // Keep any open chrome://qianwen-settings/ window live-synced with main window skin state.
    // Strictly skipped when no settings window is open (0 CDP touches to main tabs in normal chat!).
    if (opts.mode !== 'once') {
      const hasSettingsWin = Array.from(injectedTargets.values()).some(p => p && p.surface === 'settings');
      if (hasSettingsWin && Date.now() - lastSettingsSyncAt >= 1500) {
        lastSettingsSyncAt = Date.now();
        const mainState = await readMainSyncState(candidates);
        if (mainState) {
          await syncSettingsToSettingsWindows(mainState);
        }
      }
    }

    if (opts.mode === 'once') {
      onceAttempts++;
      const pages = Array.from(injectedTargets.values());
      const ok = pages.some(isPageReadyForStatus);
      if (ok || onceAttempts >= 3) {
        const out = { ok, cdpPort: opts.cdpPort, assetPort, pages };
        if (opts.json) process.stdout.write(JSON.stringify(out, null, 2) + '\n');
        cleanupAll();
        process.exit(ok ? 0 : 1);
      }
    }

    await waitWithWake(1200);
  }
}

/* ---------------- Main Entry ---------------- */

function safeRealpath(p) {
  try {
    return fs.realpathSync(p);
  } catch (_) {
    return path.resolve(p);
  }
}

function isSameScriptPath(a, b) {
  const ra = safeRealpath(a);
  const rb = safeRealpath(b);
  return process.platform === 'win32' ? ra.toLowerCase() === rb.toLowerCase() : ra === rb;
}

function spawnDetachedSelf(rawArgv) {
  fs.mkdirSync(SKIN_HOME, { recursive: true });
  const logFile = path.join(SKIN_HOME, 'cdp-daemon.log');
  const outFd = fs.openSync(logFile, 'a');
  const childArgs = [__filename, ...rawArgv.filter(a => a !== '--daemonize')];
  const child = spawn(process.execPath, childArgs, {
    detached: true,
    windowsHide: true,
    stdio: ['ignore', outFd, outFd]
  });
  child.unref();
  try { fs.closeSync(outFd); } catch (_) {}
  return child.pid;
}

const isDirectRun =
  process.argv[1] && isSameScriptPath(process.argv[1], __filename);

if (isDirectRun) {
  const rawArgv = process.argv.slice(2);
  const opts = parseArgs(rawArgv);
  if (opts.daemonize && opts.mode !== 'status' && opts.mode !== 'teardown') {
    const pid = spawnDetachedSelf(rawArgv);
    if (opts.json) {
      process.stdout.write(JSON.stringify({ ok: true, daemonized: true, pid }) + '\n');
    }
    process.exit(0);
  }
  if (opts.mode === 'status') {
    runStatus(opts);
  } else if (opts.mode === 'teardown') {
    runTeardown(opts).catch(err => {
      console.error('✗ 卸除皮肤失败:', err && err.message ? err.message : err);
      process.exit(1);
    });
  } else {
    runResident(opts).catch(err => {
      releasePidFile();
      console.error('✗ CDP 换肤守护进程异常:', err && err.message ? err.message : err);
      process.exit(1);
    });
  }
}
