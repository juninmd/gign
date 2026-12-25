import fs from 'fs';
import path from 'path';

export const DEFAULT_DEPTH = 2;
export const MAX_DEPTH = 5;
const MAX_FOLDERS = 5000;

/** A folder is a project of its own when it has a manifest; loose source files are not enough. */
const MANIFESTS = new Set([
  'package.json',
  'deno.json',
  'pyproject.toml',
  'requirements.txt',
  'Pipfile',
  'Cargo.toml',
  'go.mod',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'composer.json',
  'Gemfile',
  'pubspec.yaml',
  'mix.exs',
  'Package.swift',
]);
const MANIFEST_EXTENSIONS = ['.csproj', '.fsproj', '.vbproj', '.tf'];

/** Dependencies, build output and test samples hold manifests that are not projects of this repository. */
const SKIPPED = new Set([
  'node_modules',
  'bower_components',
  'vendor',
  'Pods',
  'venv',
  'env',
  'dist',
  'build',
  'out',
  'target',
  'bin',
  'obj',
  'coverage',
  'fixtures',
  '__fixtures__',
  'testdata',
]);

const isManifest = (name: string): boolean =>
  MANIFESTS.has(name) || MANIFEST_EXTENSIONS.some((extension) => name.endsWith(extension));

/**
 * Finds the projects below `root`, up to `depth` levels, as paths with forward slashes. Hidden folders and
 * symlinks are never followed, and a folder that cannot be read is left out.
 */
export function findSubprojects(root: string, depth = DEFAULT_DEPTH): string[] {
  const found: string[] = [];
  let level = [''];
  let visited = 0;

  for (let current = 0; current < depth && level.length > 0; current++) {
    const next: string[] = [];
    for (const parent of level) {
      for (const folder of readEntries(path.join(root, parent))) {
        if (!folder.isDirectory() || folder.name.startsWith('.') || SKIPPED.has(folder.name)) continue;
        if (++visited > MAX_FOLDERS) {
          console.warn(`[gign] stopped looking for subprojects after ${MAX_FOLDERS} folders`);
          return found.sort();
        }
        const relative = parent ? `${parent}/${folder.name}` : folder.name;
        next.push(relative);
        if (readEntries(path.join(root, relative)).some((entry) => entry.isFile() && isManifest(entry.name))) {
          found.push(relative);
        }
      }
    }
    level = next;
  }
  return found.sort();
}

function readEntries(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

/** Folder names may hold characters that mean something in a .gitignore, such as `[slug]`. */
const escapeFolder = (folder: string): string => folder.replace(/[\\*?[\]]/g, '\\$&').replace(/^[#!]/, '\\$&');

/**
 * Rewrites rules so that they only reach `folder`: a Python service must not hide the `lib/` of the
 * JavaScript package next to it. Comments are dropped, since the title already names the folder.
 */
export function scopeRules(folder: string, rules: string[]): string[] {
  const prefix = escapeFolder(folder);
  return rules.flatMap((raw) => {
    const rule = raw.trim();
    if (rule === '' || rule.startsWith('#')) return [];
    const negated = rule.startsWith('!');
    const body = negated ? rule.slice(1) : rule;
    // git anchors a rule that has a slash before its end; any other matches at every level
    const anchored = body.slice(0, -1).includes('/');
    return [`${negated ? '!' : ''}${prefix}/${anchored ? body.replace(/^\//, '') : `**/${body}`}`];
  });
}

/** Paths read from a project's own files (such as `outDir`) are relative to that project. */
export function scopePaths(folder: string, values: string[]): string[] {
  const prefix = escapeFolder(folder);
  return values.flatMap((raw) => {
    const value = raw.trim().replace(/^(?:\.?\/)+/, '');
    return value === '' || value.startsWith('!') || value.split('/').includes('..') ? [] : [`${prefix}/${value}`];
  });
}
