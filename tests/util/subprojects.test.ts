import fs from 'fs';
import os from 'os';
import path from 'path';
import { findSubprojects, scopePaths, scopeRules } from '../../src/util/subprojects.js';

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
    fs.symlinkSync(dir, path.join(dir, 'real', 'loop'), 'dir');
    expect(findSubprojects(dir, 5)).toEqual([]);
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
