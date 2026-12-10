import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  process.env.npm_lifecycle_event === 'start' ||
  process.argv.includes('--prod');

interface UploadedFileEntry {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  timestamp: number;
  buffer: Buffer;
}

interface UploadedTextEntry {
  id: string;
  text: string;
  timestamp: number;
}

interface QRSession {
  id: string;
  createdAt: number;
  lastActivity: number;
  files: Map<string, UploadedFileEntry>;
  texts: Map<string, UploadedTextEntry>;
  clients: Set<Response>;
}

const sessions = new Map<string, QRSession>();
const MAX_SESSIONS = 30;
const MAX_FILES_PER_SESSION = 24;
const MAX_TEXTS_PER_SESSION = 24;
const SESSION_TTL_MS = 15 * 60 * 1000;

function getOrCreateSession(sessionId: string): QRSession {
  const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'default';
  let session = sessions.get(safeId);
  if (!session) {
    if (sessions.size >= MAX_SESSIONS) {
      const oldestKey = sessions.keys().next().value;
      if (oldestKey) {
        const oldest = sessions.get(oldestKey);
        oldest?.clients.forEach((res) => res.end());
        sessions.delete(oldestKey);
      }
    }
    session = {
      id: safeId,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      files: new Map(),
      texts: new Map(),
      clients: new Set(),
    };
    sessions.set(safeId, session);
  }
  session.lastActivity = Date.now();
  return session;
}

setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.lastActivity > SESSION_TTL_MS && session.clients.size === 0) {
      session.files.clear();
      session.texts.clear();
      sessions.delete(id);
    }
  }
}, 60_000).unref();

function detectLocalAddresses(): Array<{ name: string; address: string; kind: 'usb' | 'wifi' | 'lan' }> {
  const interfaces = os.networkInterfaces();
  const list: Array<{ name: string; address: string; kind: 'usb' | 'wifi' | 'lan' }> = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    const lower = name.toLowerCase();
    if (
      lower.includes('vethernet') ||
      lower.includes('wsl') ||
      lower.includes('vmware') ||
      lower.includes('virtualbox') ||
      lower.includes('vbox') ||
      lower.includes('docker') ||
      lower.includes('hyper-v')
    ) {
      continue;
    }

    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;

      let kind: 'usb' | 'wifi' | 'lan' = 'lan';
      if (
        lower.includes('rndis') ||
        lower.includes('usb') ||
        lower.includes('tether') ||
        lower.includes('android') ||
        addr.address.startsWith('192.168.42.') ||
        addr.address.startsWith('192.168.43.') ||
        addr.address.startsWith('192.168.137.')
      ) {
        kind = 'usb';
      } else if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan')) {
        kind = 'wifi';
      }

      list.push({ name, address: addr.address, kind });
    }
  }

  const order = { usb: 0, wifi: 1, lan: 2 };
  list.sort((a, b) => order[a.kind] - order[b.kind]);
  return list;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function renderMobileUploadPage(sessionId: string): string {
  const safeId = escapeHtml(sessionId);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>Send Photos &amp; Documents to PrintDuniya</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #F8FAFC;
      color: #0F172A;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      background: #FFFFFF;
      border-bottom: 1px solid #E2E8F0;
      padding: 14px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .brand { font-weight: 700; font-size: 17px; letter-spacing: -0.02em; }
    .session { font-family: monospace; font-size: 12px; color: #475569; }
    main {
      flex: 1;
      padding: 18px 14px;
      max-width: 500px;
      width: 100%;
      margin: 0 auto;
    }
    .panel {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 20px;
    }
    .pc-state {
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 12px;
      color: #D97706;
    }
    .pc-state.ready { color: #16A34A; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; line-height: 1.5; margin: 0 0 16px; }
    .pick-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      min-height: 54px;
      background: #1D4ED8;
      color: #FFFFFF;
      font-size: 16px;
      font-weight: 600;
      border: none;
      border-radius: 10px;
      cursor: pointer;
    }
    .watch-btn {
      display: none;
      align-items: center;
      justify-content: center;
      width: 100%;
      min-height: 46px;
      margin-top: 10px;
      background: #EFF6FF;
      color: #1D4ED8;
      font-size: 14px;
      font-weight: 600;
      border: 1px solid #BFDBFE;
      border-radius: 10px;
      cursor: pointer;
    }
    .cam-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      min-height: 50px;
      margin-top: 10px;
      background: #0F172A;
      color: #FFFFFF;
      font-size: 15px;
      font-weight: 600;
      border: none;
      border-radius: 10px;
      cursor: pointer;
    }
    .watch-btn.active {
      background: #16A34A;
      color: #FFFFFF;
      border-color: #16A34A;
    }
    .pick-btn:active, .watch-btn:active { opacity: 0.9; }
    input[type="file"] { display: none; }
    .status {
      margin-top: 14px;
      font-size: 13px;
      font-weight: 500;
      color: #0F172A;
    }
    .status.ok { color: #16A34A; }
    .status.err { color: #DC2626; }
    .hint {
      margin-top: 12px;
      padding: 10px 12px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      font-size: 12px;
      color: #475569;
      line-height: 1.45;
    }
    .list {
      margin-top: 14px;
      border-top: 1px solid #E2E8F0;
      padding-top: 10px;
      list-style: none;
      padding-left: 0;
    }
    .list li {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      font-size: 13px;
      padding: 7px 0;
      border-bottom: 1px solid #F1F5F9;
    }
    .list strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .list span { color: #16A34A; font-weight: 600; flex-shrink: 0; }
  </style>
</head>
<body>
  <header>
    <div class="brand">PrintDuniya Drop</div>
    <div class="session">Session ${safeId}</div>
  </header>
  <main>
    <div class="panel">
      <div id="pcState" class="pc-state">Checking connection to PC...</div>
      <h1>Send Photos &amp; PDF Documents to PC</h1>
      <p>Pick customer photos or PDF documents downloaded from WhatsApp. Transfer happens directly over USB tethering or local Wi-Fi without internet.</p>
      <label class="pick-btn" for="photoInput">Select Photos or PDF Documents</label>
      <input id="photoInput" type="file" accept="image/*,application/pdf,.jpg,.jpeg,.png,.webp,.bmp,.pdf" multiple />
      <label class="cam-btn" for="camIdInput" id="camBtnLabel">Capture ID Photo with Camera (Front → Back)</label>
      <input id="camIdInput" type="file" accept="image/*" capture="environment" />
      <button id="watchBtn" type="button" class="watch-btn">Auto-Watch Folder (Send New Downloads)</button>
      <div id="status" class="status"></div>
      <div style="margin-top:16px;padding-top:14px;border-top:1px solid #E2E8F0;">
        <div style="font-size:13px;font-weight:700;margin-bottom:6px;">Beam Text, Address or Link to PC</div>
        <textarea id="textInput" rows="2" placeholder="Paste customer address, tracking ID, form number or link..." style="width:100%;padding:10px;border:1px solid #CBD5E1;border-radius:8px;font-size:13px;font-family:inherit;resize:vertical;"></textarea>
        <button id="sendTextBtn" type="button" class="watch-btn" style="display:flex;margin-top:8px;">Send Text to Counter PC</button>
      </div>
      <div class="hint">
        <strong>WhatsApp &amp; Camera Tip:</strong> Tap <strong>Capture ID Photo</strong> twice (Front, then Back) to open your phone camera directly over USB/Wi-Fi without internet, or paste text/links above.
      </div>
      <ul id="sentList" class="list"></ul>
    </div>
  </main>
  <script>
    const input = document.getElementById('photoInput');
    const camIdInput = document.getElementById('camIdInput');
    const camBtnLabel = document.getElementById('camBtnLabel');
    const textInput = document.getElementById('textInput');
    const sendTextBtn = document.getElementById('sendTextBtn');
    let camStep = 1;
    const statusEl = document.getElementById('status');
    const sentList = document.getElementById('sentList');
    const pcStateEl = document.getElementById('pcState');
    const watchBtn = document.getElementById('watchBtn');
    const sessionId = ${JSON.stringify(sessionId)};
    const VALID_EXT = /\\.(jpe?g|png|webp|bmp|gif|pdf)$/i;

    async function refreshPcState() {
      try {
        const res = await fetch('/api/qr/' + encodeURIComponent(sessionId) + '/status', { cache: 'no-store' });
        const data = await res.json();
        if (data.pcConnected) {
          pcStateEl.className = 'pc-state ready';
          pcStateEl.textContent = 'Connected: Counter PC is open and listening';
        } else {
          pcStateEl.className = 'pc-state';
          pcStateEl.textContent = 'Waiting for Counter PC tab (files will queue briefly)';
        }
      } catch {
        pcStateEl.className = 'pc-state';
        pcStateEl.textContent = 'Checking PC listener...';
      }
    }
    refreshPcState();
    setInterval(refreshPcState, 4000);

    async function uploadFiles(files) {
      if (!files.length) return;
      statusEl.className = 'status';
      statusEl.textContent = 'Sending ' + files.length + ' file(s) to counter PC...';
      const form = new FormData();
      for (const f of files) {
        form.append('photos', f, f.name);
      }
      try {
        const res = await fetch('/api/qr/' + encodeURIComponent(sessionId) + '/upload', {
          method: 'POST',
          body: form
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Upload failed');
        }
        statusEl.className = 'status ok';
        statusEl.textContent = 'Sent ' + data.count + ' file(s) — now visible on PC.';
        for (const item of data.files || []) {
          const li = document.createElement('li');
          const nameEl = document.createElement('strong');
          nameEl.textContent = item.name;
          const badge = document.createElement('span');
          badge.textContent = 'Sent to PC';
          li.appendChild(nameEl);
          li.appendChild(badge);
          sentList.prepend(li);
        }
      } catch (err) {
        statusEl.className = 'status err';
        statusEl.textContent = 'Error: ' + (err && err.message ? err.message : 'Could not send');
      }
    }

    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      await uploadFiles(files);
      input.value = '';
    });

    camIdInput.addEventListener('change', async () => {
      const raw = camIdInput.files && camIdInput.files[0];
      if (!raw) return;
      const sideLabel = camStep === 1 ? 'ID_Front' : 'ID_Back';
      const namedFile = new File([raw], sideLabel + '_' + Date.now() + '.jpg', {
        type: raw.type || 'image/jpeg'
      });
      await uploadFiles([namedFile]);
      camStep = camStep === 1 ? 2 : 1;
      camBtnLabel.textContent = camStep === 2
        ? 'Now Capture ID BACK Side with Camera'
        : 'Capture ID Photo with Camera (Front → Back)';
      camIdInput.value = '';
    });

    sendTextBtn.addEventListener('click', async () => {
      const txt = (textInput.value || '').trim();
      if (!txt) return;
      statusEl.className = 'status';
      statusEl.textContent = 'Sending text to counter PC...';
      try {
        const res = await fetch('/api/qr/' + encodeURIComponent(sessionId) + '/text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: txt })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Could not send text');
        statusEl.className = 'status ok';
        statusEl.textContent = 'Text beamed to PC clipboard / QR panel.';
        const li = document.createElement('li');
        const nameEl = document.createElement('strong');
        nameEl.textContent = txt.slice(0, 60);
        const badge = document.createElement('span');
        badge.textContent = 'Text Sent';
        li.appendChild(nameEl);
        li.appendChild(badge);
        sentList.prepend(li);
        textInput.value = '';
      } catch (err) {
        statusEl.className = 'status err';
        statusEl.textContent = 'Error: ' + (err && err.message ? err.message : 'Failed');
      }
    });

    if (typeof window.showDirectoryPicker === 'function') {
      watchBtn.style.display = 'flex';
      let watchHandle = null;
      let watchTimer = null;
      const seenKeys = new Set();

      async function scanAndPushNew() {
        if (!watchHandle) return;
        const fresh = [];
        try {
          for await (const entry of watchHandle.values()) {
            if (entry.kind !== 'file' || !VALID_EXT.test(entry.name)) continue;
            const file = await entry.getFile();
            const key = file.name + '|' + file.size + '|' + file.lastModified;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              fresh.push(file);
            }
          }
          if (fresh.length > 0) {
            await uploadFiles(fresh.slice(0, 10));
          }
        } catch {
          // Ignore transient lock while file is still downloading
        }
      }

      watchBtn.addEventListener('click', async () => {
        if (watchTimer) {
          clearInterval(watchTimer);
          watchTimer = null;
          watchHandle = null;
          watchBtn.classList.remove('active');
          watchBtn.textContent = 'Auto-Watch Folder (Send New Downloads)';
          return;
        }
        try {
          watchHandle = await window.showDirectoryPicker({ mode: 'read' });
          seenKeys.clear();
          // Seed existing files so only newly downloaded ones auto-upload
          for await (const entry of watchHandle.values()) {
            if (entry.kind !== 'file' || !VALID_EXT.test(entry.name)) continue;
            const file = await entry.getFile();
            seenKeys.add(file.name + '|' + file.size + '|' + file.lastModified);
          }
          watchBtn.classList.add('active');
          watchBtn.textContent = 'Watching Folder (Tap to Stop)';
          statusEl.className = 'status ok';
          statusEl.textContent = 'Watching "' + watchHandle.name + '" — new downloads will auto-send to PC.';
          watchTimer = setInterval(scanAndPushNew, 3000);
        } catch {
          watchHandle = null;
        }
      });
    }
  </script>
</body>
</html>`;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  const httpServer = http.createServer(app);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 20 * 1024 * 1024,
      files: 12,
    },
  });

  app.get('/api/network-info', (_req: Request, res: Response) => {
    res.json({
      port: PORT,
      ips: detectLocalAddresses(),
    });
  });

  app.get('/send/:sessionId', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || 'default');
    getOrCreateSession(sessionId);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(renderMobileUploadPage(sessionId));
  });

  app.get('/api/qr/:sessionId/status', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || 'default');
    const session = getOrCreateSession(sessionId);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      pcConnected: session.clients.size > 0,
      queuedFiles: session.files.size,
    });
  });

  app.get('/api/qr/:sessionId/files', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || 'default');
    const session = getOrCreateSession(sessionId);
    res.setHeader('Cache-Control', 'no-store');
    const files = Array.from(session.files.values()).map((f) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      size: f.size,
      timestamp: f.timestamp,
    }));
    const texts = Array.from(session.texts.values());
    res.json({ ok: true, files, texts });
  });

  app.get('/api/qr/:sessionId/events', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || 'default');
    const session = getOrCreateSession(sessionId);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    session.clients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'connected', sessionId: session.id })}\n\n`);

    for (const file of session.files.values()) {
      res.write(
        `data: ${JSON.stringify({
          type: 'file',
          file: {
            id: file.id,
            name: file.name,
            mimeType: file.mimeType,
            size: file.size,
            timestamp: file.timestamp,
          },
        })}\n\n`
      );
    }

    for (const note of session.texts.values()) {
      res.write(`data: ${JSON.stringify({ type: 'text', note })}\n\n`);
    }

    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      session.clients.delete(res);
    });
  });

  app.post('/api/qr/:sessionId/text', express.json({ limit: '64kb' }), (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || 'default');
    const session = getOrCreateSession(sessionId);
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ ok: false, error: 'Text cannot be empty' });
      return;
    }
    const text = rawText.slice(0, 4000);
    if (session.texts.size >= MAX_TEXTS_PER_SESSION) {
      const oldestId = session.texts.keys().next().value;
      if (oldestId) session.texts.delete(oldestId);
    }
    const note: UploadedTextEntry = {
      id: crypto.randomUUID(),
      text,
      timestamp: Date.now(),
    };
    session.texts.set(note.id, note);
    const payload = `data: ${JSON.stringify({ type: 'text', note })}\n\n`;
    for (const client of session.clients) {
      client.write(payload);
    }
    res.json({ ok: true, note });
  });

  app.delete('/api/qr/:sessionId/text/:textId', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || 'default');
    const textId = String(req.params.textId || '');
    const session = sessions.get(sessionId);
    if (session) {
      session.texts.delete(textId);
    }
    res.json({ ok: true });
  });

  const inferMimeType = (file: Express.Multer.File): string | null => {
    const mime = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (mime.startsWith('image/')) return mime;
    if (mime === 'application/pdf' || ext === '.pdf') return 'application/pdf';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.png') return 'image/png';
    if (ext === '.webp') return 'image/webp';
    if (ext === '.bmp') return 'image/bmp';
    if (ext === '.gif') return 'image/gif';
    return null;
  };

  app.post('/api/qr/:sessionId/upload', (req: Request, res: Response) => {
    upload.array('photos', 12)(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'File upload rejected';
        res.status(400).json({ ok: false, error: message });
        return;
      }

      const sessionId = String(req.params.sessionId || 'default');
      const session = getOrCreateSession(sessionId);
      const uploaded = (req.files as Express.Multer.File[] | undefined) || [];

      if (!uploaded.length) {
        res.status(400).json({ ok: false, error: 'No photos or documents received' });
        return;
      }

      const savedMeta: Array<{
        id: string;
        name: string;
        mimeType: string;
        size: number;
        timestamp: number;
      }> = [];

      for (const file of uploaded) {
        const resolvedMime = inferMimeType(file);
        if (!resolvedMime) continue;

        if (session.files.size >= MAX_FILES_PER_SESSION) {
          const oldestId = session.files.keys().next().value;
          if (oldestId) session.files.delete(oldestId);
        }

        const fileId = crypto.randomUUID();
        const entry: UploadedFileEntry = {
          id: fileId,
          name: file.originalname || `phone_${Date.now()}.jpg`,
          mimeType: resolvedMime,
          size: file.size,
          timestamp: Date.now(),
          buffer: file.buffer,
        };
        session.files.set(fileId, entry);

        const meta = {
          id: entry.id,
          name: entry.name,
          mimeType: entry.mimeType,
          size: entry.size,
          timestamp: entry.timestamp,
        };
        savedMeta.push(meta);

        const payload = `data: ${JSON.stringify({ type: 'file', file: meta })}\n\n`;
        for (const client of session.clients) {
          client.write(payload);
        }
      }

      if (savedMeta.length === 0) {
        res
          .status(400)
          .json({ ok: false, error: 'Only image files (JPG/PNG/WebP) and PDF documents are supported.' });
        return;
      }

      res.json({ ok: true, count: savedMeta.length, files: savedMeta });
    });
  });

  app.get('/api/qr/:sessionId/file/:fileId', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || 'default');
    const fileId = String(req.params.fileId || '');
    const session = sessions.get(sessionId);
    const entry = session?.files.get(fileId);
    if (!entry) {
      res.status(404).json({ error: 'File expired or not found' });
      return;
    }
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Cache-Control', 'no-store');
    res.send(entry.buffer);
  });

  app.delete('/api/qr/:sessionId/file/:fileId', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId || 'default');
    const fileId = String(req.params.fileId || '');
    const session = sessions.get(sessionId);
    if (session) {
      session.files.delete(fileId);
    }
    res.json({ ok: true });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/send/')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PrintDuniya Offline ready: http://localhost:${PORT}`);
    const networkAddrs = detectLocalAddresses();
    for (const item of networkAddrs) {
      console.log(`  Network (${item.kind.toUpperCase()} - ${item.name}): http://${item.address}:${PORT}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start PrintDesk server:', err);
  process.exit(1);
});
