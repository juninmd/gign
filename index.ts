#!/usr/bin/env node
import pkg from './package.json' with { type: 'json' };
import generateFile from './src/actions/generateFile.js';
import { DEFAULT_DEPTH, MAX_DEPTH } from './src/util/subprojects.js';

const USAGE = '[gign] use "gign <path>"';
const args = process.argv.slice(2);
const arg = args[0];

// A flag is not a folder: answer it instead of reporting "Directory does not exist".
if (args.length === 1 && (arg === '-h' || arg === '--help')) {
  console.info(
    `${USAGE}\n[gign] writes <path>/.gitignore from the project files it finds` +
      `\n[gign] --depth <n>: how many folder levels to search for other projects, 0 to ${MAX_DEPTH} (default ${DEFAULT_DEPTH})`,
  );
  process.exit(0);
}
if (args.length === 1 && (arg === '-v' || arg === '--version')) {
  console.info(pkg.version);
  process.exit(0);
}

let depth: number | undefined;
const flag = args.indexOf('--depth');
if (flag !== -1) {
  const [, value = ''] = args.splice(flag, 2);
  depth = Number(value);
  if (!/^\d$/.test(value) || depth > MAX_DEPTH) {
    console.error(`[gign] --depth needs a number from 0 to ${MAX_DEPTH}`);
    process.exit(1);
  }
}

if (args.length !== 1) {
  console.info(USAGE);
  process.exit(1);
}

const ok = await generateFile(args[0]!, depth);
if (!ok) process.exitCode = 1;
