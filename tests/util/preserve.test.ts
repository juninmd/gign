import fs from 'fs';
import os from 'os';
import path from 'path';
import { readCustomRules } from '../../src/util/preserve.js';

describe('custom rules preservation', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gign-preserve-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('returns nothing when there is no .gitignore yet', () => {
    expect(readCustomRules(path.join(dir, '.gitignore'))).toEqual([]);
  });

  it('keeps every rule and comment of a hand-written file', () => {
    const file = path.join(dir, '.gitignore');
    fs.writeFileSync(file, '# mine\nsecret-notes/\n\n*.bak\n');
    expect(readCustomRules(file)).toEqual(['# mine', 'secret-notes/', '', '*.bak']);
  });

  it('does not treat generated sections as custom', () => {
    const file = path.join(dir, '.gitignore');
    fs.writeFileSync(file, '### node ###\nnode_modules/\n\n### Custom rules (preserved) ###\nmine/\n');
    expect(readCustomRules(file)).toEqual(['mine/']);
  });

  it('keeps rules under headers gign never writes (gitignore.io, hand-written titles)', () => {
    const file = path.join(dir, '.gitignore');
    fs.writeFileSync(
      file,
      '### Node ###\nnode_modules/\n\n### My stuff ###\nsecret-notes/\n\n### node ###\ndist/\n\n### Environment and secrets ###\n.env\n\n### api (project) ###\nout/\n',
    );
    expect(readCustomRules(file)).toEqual(['### Node ###', 'node_modules/', '', '### My stuff ###', 'secret-notes/']);
  });

  it('keeps rules added inside a generated section, but only for sections generated in this run', () => {
    const file = path.join(dir, '.gitignore');
    fs.writeFileSync(file, '### node ###\nnode_modules/\nmy-scratch/\n\n### python ###\n__pycache__/\nold.txt\n');
    const generated = [{ title: 'node', lines: ['node_modules/', '# comment'] }];
    // python is no longer detected: its whole stale section is dropped, as before.
    expect(readCustomRules(file, generated)).toEqual(['my-scratch/']);
  });

  it('drops a comment together with its rules when all of them are generated now', () => {
    const file = path.join(dir, '.gitignore');
    fs.writeFileSync(
      file,
      '# Dependencies\nnode_modules/\n# Client reports\nreports/\nnode_modules/\n\n# Logs\n*.log\n',
    );
    const generated = [{ title: 'node', lines: ['# Logs', '*.log', 'node_modules/'] }];
    expect(readCustomRules(file, generated)).toEqual(['# Client reports', 'reports/', 'node_modules/']);
  });

  it('keeps the comment of a rule appended to a generated section, not the generated comments', () => {
    const file = path.join(dir, '.gitignore');
    fs.writeFileSync(file, '### node ###\n# Logs\n*.log\n\n# Old scratch files\nscratch/\n');
    const generated = [{ title: 'node', lines: ['# Logs', '*.log'] }];
    expect(readCustomRules(file, generated)).toEqual(['# Old scratch files', 'scratch/']);
  });
});
