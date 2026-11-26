// Segundo servidor de desarrollo (puerto 3005, carpeta .next-alt): no pisa al principal.
import { spawn } from 'node:child_process';

const child = spawn('npx', ['next', 'dev', '-p', '3005'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, NEXT_DIST_DIR: '.next-alt' },
});
child.on('exit', (code) => process.exit(code ?? 0));
