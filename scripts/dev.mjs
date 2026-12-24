import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const cmd = isWin ? 'pnpm.cmd' : 'pnpm';

const children = [
  spawn(cmd, ['--filter', '@lakehouse/server', 'dev'], { stdio: 'inherit', shell: isWin }),
  spawn(cmd, ['--filter', '@lakehouse/web', 'dev'], { stdio: 'inherit', shell: isWin })
];

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
