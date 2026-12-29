import { jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { findSubprojects, ignoredFolders, isMissingFrom, scopePaths, scopeRules } from '../../src/util/subprojects.js';

describe('findSubprojects', () => {
  let dir: string;
  const add = (file: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), '');
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gign-subprojects-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('lists the folders with a manifest down to the given depth', () => {
    for (const file of ['package.json', 'api/go.mod', 'apps/web/package.json', 'infra/main.tf', 'a/b/c/Cargo.toml'])
      add(file);
    expect(findSubprojects(dir)).toEqual(['api', 'apps/web', 'infra']);
    expect(findSubprojects(dir, 3)).toEqual(['a/b/c', 'api', 'apps/web', 'infra']);
    expect(findSubprojects(dir, 0)).toEqual([]);
  });

  it('does not enter dependencies, build output, samples, hidden folders or symlinks', () => {
    for (const folder of ['node_modules/x', 'vendor/x', 'dist', 'tests/fixtures', '.cache/x'])
      add(`${folder}/package.json`);
    add('real/readme.txt');
    fs.symlinkSync(dir, path.join(dir, 'real', 'loop'), process.platform === 'win32' ? 'junction' : 'dir');
    expect(findSubprojects(dir, 5)).toEqual([]);
  });

  it('leaves out a folder whose name would write rules of its own', () => {
    // Windows cannot create a directory with a newline in its name.
    const entries = [{ name: 'x\n*', isDirectory: () => true }] as unknown as ReturnType<typeof fs.readdirSync>;
    const read = jest.spyOn(fs, 'readdirSync').mockReturnValueOnce(entries);
    try {
      expect(findSubprojects(dir)).toEqual([]);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      read.mockRestore();
    }
  });
});

describe('ignoredFolders', () => {
  it('reads plain names, and a negation brings the folder back', () => {
    const isIgnored = ignoredFolders(['tmp/', '/old', 'a/b', '*.log', 'lib', '!/packages/lib/', '**/gen']);
    expect(['tmp', 'x/tmp', 'old', 'a/b', 'lib', 'x/gen'].filter(isIgnored)).toHaveLength(6);
    expect(['x/old', 'x/a/b', 'packages/lib', 'app'].filter(isIgnored)).toEqual([]);
  });
});

describe('isMissingFrom', () => {
  it('counts only the rules of the root that reach the project', () => {
    const root = new Set(['target', 'dist', '/vendor/', '**/*.set/x', 'docs/_build/', 'src-tauri/target', '.yarn/*']);
    const missing = (folder: string, rules: string[]) =>
      rules.filter(isMissingFrom(root, path.resolve('nowhere'), folder));
    const rules = ['target/', '/dist', 'web/dist/', '**/*.set/x', '/vendor/', 'docs/_build/', '.yarn/*', '*.pyc'];
    expect(missing('api', rules)).toEqual(['/vendor/', 'docs/_build/', '*.pyc']);
    expect(missing('src-tauri', ['src-tauri/target'])).toEqual([]);
  });
});

describe('scopeRules', () => {
  it('keeps the meaning of each kind of rule inside the folder', () => {
    const rules = ['# Logs', '', '*.log', '/build', 'docs/_build/', '!keep.log', 'dist/', '**/tmp/x'];
    expect(scopeRules('services/api', rules)).toEqual([
      'services/api/**/*.log',
      'services/api/build',
      'services/api/docs/_build/',
      '!services/api/**/keep.log',
      'services/api/**/dist/',
      'services/api/**/tmp/x',
    ]);
  });

  it('escapes folder names that would read as patterns', () => {
    expect(scopeRules('app/[slug]', ['*.log'])).toEqual(['app/\\[slug\\]/**/*.log']);
    expect(scopeRules('#old', ['*.log'])).toEqual(['\\#old/**/*.log']);
  });
});

describe('scopePaths', () => {
  it('places declared paths under the folder and refuses the ones that leave it', () => {
    expect(scopePaths('web', ['dist', './out/', '/gen', '../other', '!x', ''])).toEqual([
      'web/dist',
      'web/out/',
      'web/gen',
    ]);
  });
});
