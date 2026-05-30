import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const source = resolve(root, 'public/motoflash-logo.png');

if (!existsSync(source)) {
  throw new Error('Arquivo public/motoflash-logo.png não encontrado.');
}

function ensureDir(file) {
  mkdirSync(dirname(file), { recursive: true });
}

function sips(args) {
  execFileSync('sips', args, { stdio: 'inherit' });
}

const icon192 = resolve(root, 'public/icon-192.png');
const icon512 = resolve(root, 'public/icon-512.png');
const apple = resolve(root, 'public/apple-touch-icon.png');
const ogSquare = resolve('/tmp/motoflash-og-square.png');
const og = resolve(root, 'public/og-image.png');
const androidIcon = resolve(root, 'android/app/src/main/res/drawable/motoflash_icon.png');

[icon192, icon512, apple, og, androidIcon].forEach(ensureDir);

sips(['-z', '192', '192', source, '--out', icon192]);
sips(['-z', '512', '512', source, '--out', icon512]);
sips(['-z', '180', '180', source, '--out', apple]);
sips(['-z', '512', '512', source, '--out', androidIcon]);
sips(['-z', '630', '630', source, '--out', ogSquare]);
sips(['--padToHeightWidth', '630', '1200', '--padColor', '000000', ogSquare, '--out', og]);
