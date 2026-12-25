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
  'cdk.out',
  'fixtures',
  '__fixtures__',
  'testdata',
]);

const isManifest = (name: string): boolean =>
  MANIFESTS.has(name) || MANIFEST_EXTENSIONS.some((extension) => name.endsWith(extension));

/** A line break in a folder name would turn into rules of its own in the .gitignore. */
const isWritable = (name: string): boolean => !/[\r\n]/.test(name);

/**
 * Finds the projects below `root`, up to `depth` levels, as paths with forward slashes. Hidden folders,
 * symlinks and folders that `isIgnored` names are never followed, nor are other repositories (submodules),
 * where these rules do not apply. A folder that cannot be read is left out.
 */
export function findSubprojects(
  root: string,
  depth = DEFAULT_DEPTH,
  isIgnored: (folder: string) => boolean = () => false,
): string[] {
  const found: string[] = [];
  let level = [''];
  let visited = 0;

  for (let current = 0; current < depth && level.length > 0; current++) {
    const next: string[] = [];
    for (const parent of level) {
      for (const folder of readEntries(path.join(root, parent))) {
        if (!folder.isDirectory() || folder.name.startsWith('.') || SKIPPED.has(folder.name)) continue;
        if (!isWritable(folder.name)) continue;
        if (++visited > MAX_FOLDERS) {
          console.warn(`[gign] stopped looking for subprojects after ${MAX_FOLDERS} folders`);
          return found.sort();
        }
        const relative = parent ? `${parent}/${folder.name}` : folder.name;
        if (isIgnored(relative)) continue;
        const entries = readEntries(path.join(root, relative));
        if (entries.some((entry) => entry.name === '.git')) continue;
        next.push(relative);
        if (entries.some((entry) => entry.isFile() && isManifest(entry.name))) {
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

/** git anchors a rule that has a slash before its end; any other matches at every level. */
const isAnchored = (rule: string): boolean => rule.slice(0, -1).includes('/');

/** Says whether the plain names in `rules` (`tmp/`, `/packages/old`) make git ignore `folder`. */
export function ignoredFolders(rules: Iterable<string>): (folder: string) => boolean {
  const names = new Set<string>();
  const kept = new Set<string>();
  for (const rule of rules) {
    const negated = rule.startsWith('!');
    const body = (negated ? rule.slice(1) : rule).replace(/\/$/, '').replace(/^\*\*\//, '');
    (negated ? kept : names).add(body.includes('/') ? `/${body.replace(/^\//, '')}` : body);
  }
  return (folder) => {
    const keys = [folder.slice(folder.lastIndexOf('/') + 1), `/${folder}`];
    return keys.some((key) => names.has(key)) && !keys.some((key) => kept.has(key));
  };
}

/** Editor and Node.js rules that every package.json brings, but only a package that has the folder needs. */
const RARE_IN_PACKAGES = /^!?(build\/Release$|\.(idea|vscode|yarn|vuepress|vitepress)\/)/;

/**
 * Says whether a rule of the project in `folder` still has to be written, given the rules of the root. An
 * anchored one, such as `/vendor/`, only reaches the root, so the project needs its own.
 */
export function isMissingFrom(covered: Set<string>, root: string, folder: string): (rule: string) => boolean {
  // "target" also covers "target/"
  const has = (rule: string): boolean => covered.has(rule) || covered.has(rule.replace(/\/$/, ''));
  return (raw) => {
    const rule = raw.trim();
    if (!isAnchored(rule) || /^!?\*\*\//.test(rule)) return !has(rule);
    if (RARE_IN_PACKAGES.test(rule) && has(rule))
      return !rule.startsWith('build') && fs.existsSync(path.join(root, folder, /[^!/]+/.exec(rule)![0]));
    // "/dist" of the project is already covered by a "dist" that reaches every level
    const parts = rule.split(/(?<=.\/)/);
    if (!rule.startsWith('!') && parts.some((part) => has(part.replace(/^\//, '')))) return false;
    // "src-tauri/target" read inside src-tauri: the rule of the root is about this same folder
    return !(has(rule) && rule.startsWith(`${folder}/`));
  };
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
    return [`${negated ? '!' : ''}${prefix}/${isAnchored(body) ? body.replace(/^\//, '') : `**/${body}`}`];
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
