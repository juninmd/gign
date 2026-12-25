import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const CLI = path.resolve('dist/index.js');

describe('CLI on a repository with several projects', () => {
  let dir: string;
  const add = (file: string, content = '') => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  };
  const run = (...args: string[]) => {
    const { status, stdout, stderr } = spawnSync('node', [CLI, dir, ...args], { encoding: 'utf8' });
    return { status, stdout, stderr, gitignore: fs.readFileSync(path.join(dir, '.gitignore'), 'utf8') };
  };
  /** Asks git itself, so the test covers what the rules mean and not only how they are written. */
  const ignored = (file: string) =>
    spawnSync('git', ['-C', dir, 'check-ignore', '-q', '--no-index', file]).status === 0;

  beforeAll(() => {
    execFileSync('npm', ['run', 'build'], { stdio: 'ignore' });
  });

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gign-monorepo-'));
    execFileSync('git', ['init', '-q', dir]);
    add('package.json', '{}');
    add('packages/ui/package.json', '{}');
    add('services/api/requirements.txt');
    add('services/[beta]/go.mod');
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('ignores what each project generates, only inside that project', () => {
    const { status, stdout } = run();
    expect(status).toBe(0);
    expect(stdout).toContain('[gign] services/api: python');

    expect(ignored('services/api/__pycache__/app.pyc')).toBe(true);
    expect(ignored('services/api/src/deep/__pycache__/app.pyc')).toBe(true);
    expect(ignored('services/api/lib/six.py')).toBe(true);
    // Python ignores lib/, which is source code in many JavaScript packages
    expect(ignored('packages/ui/lib/button.js')).toBe(false);
    expect(ignored('services/[beta]/app.test')).toBe(true);
    expect(ignored('services/api/main.py')).toBe(false);
  });

  it('does not repeat for a subfolder what the root already ignores', () => {
    const { gitignore } = run();
    expect(gitignore).not.toContain('### packages/ui (project) ###');
    expect(ignored('packages/ui/node_modules/x/index.js')).toBe(true);
  });

  it('does not repeat the Tauri paths that the root already lists', () => {
    add('src-tauri/tauri.conf.json', '{}');
    add('src-tauri/Cargo.toml');
    const { gitignore } = run();
    expect(gitignore).toContain('src-tauri/target');
    expect(gitignore).not.toContain('src-tauri/src-tauri');
  });

  it('keeps the paths a project declares relative to it', () => {
    add(
      'packages/ui/package.json',
      JSON.stringify({
        gign: { manual: [{ tag: 'mine', search: [{ filename: 'package.json', path: './generated/' }] }] },
      }),
    );
    run();
    expect(ignored('packages/ui/generated/a.js')).toBe(true);
    expect(ignored('generated/a.js')).toBe(false);
  });

  it('writes the same file twice and drops the section of a removed project', () => {
    const first = run().gitignore;
    expect(run().gitignore).toBe(first);
    fs.rmSync(path.join(dir, 'services/api'), { recursive: true });
    expect(run().gitignore).not.toContain('services/api');
  });

  it('looks as deep as --depth says and refuses anything else', () => {
    expect(run('--depth', '0').gitignore).not.toContain('(project) ###\nservices');
    expect(run('--depth', '0').gitignore).not.toContain('services/api');
    expect(run('--depth', '1').gitignore).not.toContain('services/api');
    expect(run('--depth', '2').gitignore).toContain('services/api');
    for (const depth of ['9', '-1', 'x', '']) {
      const { status, stderr } = run('--depth', depth);
      expect(status).toBe(1);
      expect(stderr).toContain('--depth needs a number from 0 to 5');
    }
  });
});
