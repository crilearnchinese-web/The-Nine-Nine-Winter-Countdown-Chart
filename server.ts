import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer, ViteDevServer } from 'vite';
import { renderShareCardJpeg } from './server/shareCardRenderer';
import { decodeCodeToPigments } from './src/utils/shareCodec';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);

function getPublicOrigin(req: Request): string {
  const configured = (process.env.VITE_SITE_URL || process.env.APP_URL || '').replace(
    /\/+$/,
    ''
  );
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  if (/^[A-Za-z0-9.:-]+$/.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  return `http://localhost:${PORT}`;
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectShareMeta(
  html: string,
  origin: string,
  artCode: string | null,
  hasValidArt: boolean
): string {
  const pageUrl = hasValidArt && artCode ? `${origin}/?art=${artCode}` : `${origin}/`;
  const ogImageUrl =
    hasValidArt && artCode
      ? `${origin}/api/share-card?art=${artCode}`
      : `${origin}/og-image.jpg`;
  const imgW = hasValidArt ? '1200' : '1376';
  const imgH = hasValidArt ? '630' : '768';
  const title = hasValidArt
    ? 'My Winter Solstice Cold-Dispelling Chart'
    : 'Winter Solstice Plum Scroll – Cold-Dispelling Chart';
  const description = hasValidArt
    ? 'I painted all 81 plum blossom petals in my Winter Solstice Cold-Dispelling Chart! Open this link to admire it or paint your own.'
    : 'Paint 81 plum blossom petals in this interactive Winter Solstice Cold-Dispelling Chart and unlock nine traditional solstice stories as winter turns to spring.';

  let out = html.replaceAll('__OG_IMAGE_URL__', escapeAttr(ogImageUrl));

  // Replace existing absolute/relative image URLs inside built dist/index.html if present
  out = out.replace(
    /(<meta\s+(?:property="og:image"|name="twitter:image"|itemprop="image")\s+content=")[^"]*(")/g,
    `$1${escapeAttr(ogImageUrl)}$2`
  );
  out = out.replace(
    /(<link\s+rel="image_src"\s+href=")[^"]*(")/g,
    `$1${escapeAttr(ogImageUrl)}$2`
  );
  out = out.replace(
    /(<meta\s+property="og:image:width"\s+content=")[^"]*(")/g,
    `$1${imgW}$2`
  );
  out = out.replace(
    /(<meta\s+property="og:image:height"\s+content=")[^"]*(")/g,
    `$1${imgH}$2`
  );
  out = out.replace(
    /(<meta\s+(?:property="og:title"|name="twitter:title"|itemprop="name")\s+content=")[^"]*(")/g,
    `$1${escapeAttr(title)}$2`
  );
  out = out.replace(
    /(<meta\s+(?:property="og:description"|name="twitter:description"|itemprop="description"|name="description")\s+content=")[^"]*(")/g,
    `$1${escapeAttr(description)}$2`
  );
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(title)}</title>`);

  // Add canonical og:url right before </head>
  out = out.replace(
    '</head>',
    `    <meta property="og:url" content="${escapeAttr(pageUrl)}" />\n  </head>`
  );

  // Update Schema.org JSON-LD image URL
  out = out.replace(
    /("image"\s*:\s*")[^"]*(")/,
    `$1${escapeAttr(ogImageUrl)}$2`
  );

  return out;
}

async function createApp() {
  const app = express();
  app.set('trust proxy', true);

  // Dynamic finished-artwork JPEG thumbnail for social link previews
  app.get('/api/share-card', async (req: Request, res: Response) => {
    const rawCode = typeof req.query.art === 'string' ? req.query.art.trim() : '';
    const pigments = decodeCodeToPigments(rawCode);
    if (!pigments) {
      res.status(400).json({ error: 'Invalid artwork code' });
      return;
    }

    try {
      const jpeg = await renderShareCardJpeg(rawCode, pigments);
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(jpeg);
    } catch (err) {
      console.error('Failed to render share card:', err);
      const fallback = path.join(__dirname, 'public/og-image.jpg');
      if (fs.existsSync(fallback)) {
        res.sendFile(fallback);
        return;
      }
      res.status(500).json({ error: 'Failed to generate artwork thumbnail' });
    }
  });

  let vite: ViteDevServer | null = null;
  if (!IS_PROD) {
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
  }

  // SPA HTML handler with dynamic OpenGraph / Twitter / QQ / WeChat / Feishu meta tags
  app.use('*', async (req: Request, res: Response) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).end();
      return;
    }

    const origin = getPublicOrigin(req);
    const rawArt = typeof req.query.art === 'string' ? req.query.art.trim() : '';
    const hasValidArt = Boolean(rawArt && decodeCodeToPigments(rawArt));

    try {
      let template: string;
      if (!IS_PROD && vite) {
        const indexPath = path.resolve(__dirname, 'index.html');
        template = fs.readFileSync(indexPath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
      } else {
        const distIndexPath = path.resolve(__dirname, 'dist/index.html');
        template = fs.readFileSync(distIndexPath, 'utf-8');
      }

      const html = injectShareMeta(template, origin, hasValidArt ? rawArt : null, hasValidArt);
      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    } catch (err) {
      if (vite) vite.ssrFixStacktrace(err as Error);
      console.error('SSR HTML handler error:', err);
      res.status(500).send('Internal Server Error');
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cold-Dispelling Chart server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
