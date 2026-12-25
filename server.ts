import express from 'express';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const PORT = 3000;

// Server ini sengaja tidak menyimpan apa pun. Disk Cloud Run hilang setiap kali server mulai ulang,
// jadi semua data ada di Firestore dan hak aksesnya diatur oleh firestore.rules.
async function startServer() {
  const app = express();

  app.get('/api/waktu', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ nowMs: Date.now() });
  });
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Alamat tidak ditemukan.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server Lapor tadz! berjalan di http://0.0.0.0:${PORT}`);
  });
}

void startServer();
