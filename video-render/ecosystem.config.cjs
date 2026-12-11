// pm2 en Hetzner: `pm2 start ecosystem.config.cjs && pm2 save`.
// Las claves NO van acá: SUPABASE_SERVICE_ROLE_KEY en /opt/alcohn-video-render/.env (ver README).
module.exports = {
  apps: [
    {
      name: 'alcohn-video-render',
      script: 'worker.mjs',
      interpreter: 'node',
      node_args: '--env-file=.env',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      // Chrome con WebGL por software usa bastante memoria mientras graba.
      max_memory_restart: '1500M',
      kill_timeout: 600000, // deja terminar el pedido en curso
      env: {
        NODE_ENV: 'production',
        VIDEO_WEB_BASE: 'https://www.alcohnsellos.com',
        VIDEO_POLL_MS: 20000,
      },
    },
  ],
};
