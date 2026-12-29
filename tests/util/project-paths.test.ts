import fs from 'fs';
import os from 'os';
import path from 'path';
import getProjectTags from '../../src/util/project.js';

describe('project path containment with the real filesystem', () => {
  let dir: string;
  let outside: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gign-project-'));
    outside = fs.mkdtempSync(path.join(os.tmpdir(), 'gign-outside-'));
    fs.mkdirSync(path.join(dir, '.git'));
    fs.mkdirSync(path.join(dir, 'config'));
    fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify({ token: 'outside-token' }));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });

  const writeConfig = (search: Record<string, string>[]) => {
    fs.writeFileSync(path.join(dir, '.gignrc.json'), JSON.stringify({ manual: [{ tag: 'leak', search }] }));
  };

  it('does not follow a symlinked file outside the project', () => {
    if (process.platform === 'win32') return;
    fs.symlinkSync(path.join(outside, 'secret.json'), path.join(dir, 'link.json'));
    fs.symlinkSync(path.join(outside, 'secret.json'), path.join(dir, 'config', 'link.json'));
    writeConfig([
      { filename: 'link.json', struct: 'token' },
      { filename: 'config/link.json', struct: 'token' },
    ]);

    const [, ignorePaths] = getProjectTags(dir);

    expect(ignorePaths.leak?.values).toEqual([]);
  });

  it('ignores JSON files larger than 1 MiB', () => {
    const big = JSON.stringify({ token: 'x'.repeat(1024 * 1024) });
    fs.writeFileSync(path.join(dir, 'big.json'), big);
    writeConfig([{ filename: 'big.json', struct: 'token' }]);

    const [, ignorePaths] = getProjectTags(dir);

    expect(ignorePaths.leak?.values).toEqual([]);
  });

  it('accepts a symlink that stays inside the project', () => {
    fs.writeFileSync(path.join(dir, 'config', 'app.json'), JSON.stringify({ build: { outDir: 'dist/' } }));
    // A directory junction works without administrator privileges on Windows.
    const windows = process.platform === 'win32';
    if (windows) fs.symlinkSync(path.join(dir, 'config'), path.join(dir, 'link'), 'junction');
    else fs.symlinkSync(path.join(dir, 'config', 'app.json'), path.join(dir, 'link.json'));
    const filename = windows ? path.join('link', 'app.json') : 'link.json';
    writeConfig([{ filename, struct: 'build.outDir' }]);

    const [, ignorePaths] = getProjectTags(dir);

    expect(ignorePaths.leak?.values).toEqual(['dist/']);
  });
});
