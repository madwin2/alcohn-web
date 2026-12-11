// pm2 en Hetzner: `pm2 start ecosystem.config.cjs && pm2 save`.
// Las claves NO van acá: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env (ver README).
module.exports = {
  apps: [
    {
      name: 'alcohn-video-render',
      // Dentro de su propio grupo de CPU con peso bajo (el bot tiene 100): el servidor tiene 2
      // núcleos y Chrome se sube solo la prioridad del proceso gráfico, así que `nice` no alcanza.
      // Si el bot está quieto, el generador usa toda la CPU; si el bot trabaja, el bot primero.
      // --experimental-websocket: supabase-js pide el WebSocket nativo (Node 22); en Node 20 va con flag.
      script: '/usr/bin/systemd-run',
      args: ['--scope', '--quiet', '-p', 'CPUWeight=20', '-p', 'MemoryMax=1800M', '/usr/bin/node', '--experimental-websocket', '--env-file=.env', 'worker.mjs'],
      interpreter: 'none',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      kill_timeout: 600000, // deja terminar el pedido en curso
      env: {
        NODE_ENV: 'production',
        VIDEO_WEB_BASE: 'https://www.alcohnsellos.com',
        VIDEO_POLL_MS: 20000,
      },
    },
  ],
};
