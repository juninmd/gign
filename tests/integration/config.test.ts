import { execSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

describe('CLI with a custom config that has mistakes', () => {
  let dir: string;
  const run = (config: unknown) => {
    fs.writeFileSync(path.join(dir, '.gignrc.json'), JSON.stringify(config));
    const { status, stderr } = spawnSync('node', ['dist/index.js', dir], { encoding: 'utf8' });
    const file = path.join(dir, '.gitignore');
    return { status, stderr, gitignore: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '' };
  };

  beforeAll(() => {
    execSync('npm run build', { stdio: 'ignore' });
  });

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gign-config-'));
    fs.mkdirSync(path.join(dir, '.git'));
    fs.writeFileSync(path.join(dir, 'package.json'), '{}');
    fs.writeFileSync(path.join(dir, 'main.tf'), '');
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('ignores the wrong entries, says which ones, and still applies the right ones', () => {
    const good = { tag: 'mytool', search: [{ filename: 'main.tf', path: 'build-output/' }] };
    const { status, stderr, gitignore } = run({
      pattern: ['main.tf', { a: 'main.tf' }, { b: [1, 'main.tf'] }],
      manual: [{ tag: 'x', search: [{ path: 'build/' }, { filename: 'main.tf', path: 7 }] }, { search: [] }, good],
    });

    expect(status).toBe(0);
    for (const entry of ['pattern[0]', 'pattern[1].a', 'part of pattern[2].b', 'manual[0].search[0]', 'manual[1]']) {
      expect(stderr).toContain(`[gign] .gignrc.json: ignoring ${entry},`);
    }
    expect(stderr).toContain('ignoring manual[0].search[1],');
    expect(gitignore).toContain('### mytool (project) ###\nbuild-output/');
    expect(gitignore).toContain('node_modules');
  });

  it('warns when "pattern" is an object instead of a list', () => {
    const { status, stderr } = run({ pattern: { mytool: ['main.tf'] } });
    expect(status).toBe(0);
    expect(stderr).toContain('[gign] .gignrc.json: ignoring "pattern", expected a list');
  });

  it('reads every tag of a pattern entry, not only the first', () => {
    // "rust" and "python" have bundled rules, so detection shows up in the file
    const { stderr, gitignore } = run({ pattern: [{ rust: ['main.tf'], python: ['main.tf'] }] });
    expect(stderr).toBe('');
    expect(gitignore).toContain('### rust ###');
    expect(gitignore).toContain('### python ###');
  });
});
