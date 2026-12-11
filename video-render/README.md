# Generador de videos del sello

Graba los dos videos 9:16 (1080 × 1920, 8 s) del sello de cada pedido cuando queda vectorizado:

- `whatsapp.mp4`: "Así va a quedar el sello de …". Va en el WhatsApp `diseno_vectorizado_video`.
- `compartir.mp4`: "Nuestro sello de bronce ya está en camino". Se comparte desde `/pedido/{id}`.

La escena es la página de la web `/render/video-pedido/{orden}?v=whatsapp|compartir`, la misma
que se ve en vivo en `/demo-video-reel` (solo en desarrollo). Chrome sin pantalla la recorre
cuadro por cuadro (`window.__reel.setFrame(n)`) y ffmpeg arma el MP4.

## Circuito

1. En la app, todos los sellos del pedido pasan a VECTORIZADO → trigger de Supabase →
   `avisar_diseno_vectorizado` encola el pedido en `videos_pedido` (no manda todavía).
2. `worker.mjs` (este generador, en Hetzner) toma el pedido con `reclamar_video_pedido()`,
   graba los dos MP4 y los sube al bucket `videos-pedido`.
3. `video_pedido_listo(...)` guarda las URLs y manda el aviso con el video
   (`webhook-bot` → bot → plantilla `diseno_vectorizado_video`).
4. Si falla 3 veces, o pasan 45 min sin video, el aviso sale sin video (plantilla de siempre).

SQL: `App-Alcohn-Final/migration_whatsapp_diseno_vectorizado_video.sql` (trae el orden para activarlo).
Apagar los videos sin tocar nada más: `UPDATE videos_pedido_config SET activo = false;`

## Probar en la PC

Con la web corriendo en `localhost:3001` (`npm run dev` en la raíz):

```bash
cd video-render
npm install
# Pedido de ejemplo (vector de ejemplo de la web):
node render.mjs --orden 0000a001-0000-4000-8000-000000000000 --base http://localhost:3001
# Un pedido real (su vector ya tiene que estar en la web):
node render.mjs --orden <uuid> --base https://www.alcohnsellos.com --marca "Nombre"
```

Los MP4 quedan en `out/<orden>/`.

## Instalar en Hetzner

```bash
# Librerías que necesita el Chrome de puppeteer (Ubuntu/Debian)
apt-get install -y libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
  libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libpango-1.0-0 libcairo2 \
  fonts-liberation

mkdir -p /opt/alcohn-video-render
# copiar package.json, package-lock.json, render.mjs, worker.mjs, ecosystem.config.cjs
cd /opt/alcohn-video-render && npm ci

cat > .env <<'EOF'
SUPABASE_URL=https://dgbyrejfcqearevvzdmf.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
EOF
chmod 600 .env

pm2 start ecosystem.config.cjs && pm2 save
pm2 logs alcohn-video-render
```

ffmpeg viene con `ffmpeg-static` (no hace falta instalarlo). El servidor no tiene placa de video:
Chrome dibuja el 3D por software (SwiftShader), por eso cada video tarda unos minutos.
