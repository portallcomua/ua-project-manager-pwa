import express from 'express';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().trim();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'localhost.localdomain' ||
    host.endsWith('.local') ||
    host === '::1' ||
    host === '0.0.0.0'
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (host.includes(':')) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

function validateProxyTarget(siteUrl: unknown, restPath: unknown): string | null {
  if (typeof siteUrl !== 'string' || typeof restPath !== 'string') return null;
  const cleanSite = siteUrl.trim().replace(/\/+$/, '');
  if (!cleanSite.startsWith('https://')) return null;

  let parsed: URL;
  try {
    parsed = new URL(cleanSite);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || isPrivateOrBlockedHost(parsed.hostname)) {
    return null;
  }

  const trimmedPath = restPath.trim();
  if (!trimmedPath.startsWith('/wp-json/') || trimmedPath.includes('..') || trimmedPath.includes('\r') || trimmedPath.includes('\n')) {
    return null;
  }

  return `${parsed.origin}${trimmedPath}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/download-pwa-site', async (_req, res) => {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexHtml)) {
      res.status(503).json({ message: 'Збірка додатка ще не готова. Зачекайте або виконайте npm run build.' });
      return;
    }

    const outZip = '/tmp/uapm-pwa-site.zip';
    const pyScript = [
      'import os, sys, zipfile',
      'dist_dir, out_zip = sys.argv[1], sys.argv[2]',
      'with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as zf:',
      '    for root, dirs, files in os.walk(dist_dir):',
      '        rel_root = os.path.relpath(root, dist_dir)',
      '        if rel_root == "downloads" or rel_root.startswith("downloads" + os.sep) or rel_root.startswith("assets" + os.sep + "aistudio"):',
      '            continue',
      '        for f in files:',
      '            full = os.path.join(root, f)',
      '            arc = os.path.relpath(full, dist_dir)',
      '            zf.write(full, arc)',
    ].join('\n');

    try {
      await execFileAsync('python3', ['-c', pyScript, distDir, outZip]);
      res.download(outZip, 'uapm-pwa-site.zip');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Помилка формування архіву';
      res.status(500).json({ message });
    }
  });

  app.post('/api/wp-proxy', async (req, res) => {
    const { siteUrl, path: restPath, method = 'GET', authorization, body } = req.body ?? {};
    const upperMethod = String(method || 'GET').toUpperCase();
    if (!ALLOWED_METHODS.has(upperMethod)) {
      res.status(400).json({ message: 'Непідтримуваний HTTP-метод.' });
      return;
    }

    const targetUrl = validateProxyTarget(siteUrl, restPath);
    if (!targetUrl) {
      res.status(400).json({
        message: 'Вкажіть коректну публічну HTTPS-адресу сайту та REST-шлях /wp-json/...',
      });
      return;
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (typeof authorization === 'string' && authorization.trim()) {
      headers.Authorization = authorization.trim();
    }

    const init: RequestInit = {
      method: upperMethod,
      headers,
      signal: AbortSignal.timeout(22000),
    };

    if (upperMethod !== 'GET' && upperMethod !== 'HEAD' && body !== undefined) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    try {
      const upstream = await fetch(targetUrl, init);
      const text = await upstream.text();
      const contentType = upstream.headers.get('content-type') || '';

      res.status(upstream.status);
      if (contentType.includes('application/json')) {
        try {
          res.json(JSON.parse(text));
          return;
        } catch {
          // Fallback to plain text if upstream sent malformed JSON
        }
      }
      res.type(contentType || 'text/plain; charset=utf-8').send(text);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Помилка підключення до WordPress';
      res.status(502).json({
        code: 'uapm_proxy_unreachable',
        message: `Не вдалося з’єднатися з WordPress-сайтом: ${message}`,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist', 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/downloads/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UA Project Manager Companion listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
