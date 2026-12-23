#!/usr/bin/env node
// Puts the skill where Claude Code finds it, installs its two packages, and says what else is missing.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import {spawnSync} from 'node:child_process'; import {fileURLToPath} from 'node:url';
const win = process.platform === 'win32', from = path.join(path.dirname(fileURLToPath(import.meta.url)), 'skills', 'one-shot');
const to = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'skills', 'one-shot');
if (Number(process.versions.node.split('.')[0]) < 20) { console.error('Node 20 or newer is needed.'); process.exit(1); }
if (fs.existsSync(to) && !fs.existsSync(path.join(to, 'engine', 'stage.js'))) { console.error(`${to} already holds a different skill. Move it first.`); process.exit(1); }
const skip = ['node_modules', 'out', 'audio', '__pycache__'];
fs.cpSync(from, to, {recursive: true, filter: f => !skip.includes(path.basename(f))});
const npm = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], {cwd: path.join(to, 'engine'), stdio: 'inherit', shell: win});
if (npm.status) { console.error('npm could not install the engine.'); process.exit(1); }
const has = (c, a) => spawnSync(c, a, {shell: win, stdio: 'ignore'}).status === 0, py = win ? 'python' : 'python3', missing = [];
if (!has('ffmpeg', ['-version'])) missing.push('ffmpeg: https://ffmpeg.org/download.html');
if (!has(py, ['-c', '"import numpy,scipy"'.slice(win ? 0 : 1, win ? undefined : -1)])) missing.push(`numpy and scipy, for sound: ${py} -m pip install numpy scipy`);
console.log(`\nInstalled in ${to}`); if (missing.length) console.log(`Still needed:\n  ${missing.join('\n  ')}`);
console.log('\nOpen a new Claude Code session and type:  /one-shot make a video that never cuts');
