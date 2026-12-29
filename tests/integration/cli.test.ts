import { execFileSync, execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('CLI Integration Tests', () => {
  const testDir = path.join(__dirname, 'test project');
  const gitignorePath = path.join(testDir, '.gitignore');
  const run = (...args: string[]) =>
    execFileSync(process.execPath, ['dist/index.js', ...args], { encoding: 'utf8', stdio: 'pipe' });

  beforeAll(() => {
    execSync('npm run build', { stdio: 'ignore' });

    // Setup a dummy project directory
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir);
    }
    fs.writeFileSync(path.join(testDir, 'package.json'), JSON.stringify({ name: 'test-project' }));
    // Create a dummy node_modules directory to trigger node tag and manual paths if relevant
    if (!fs.existsSync(path.join(testDir, 'node_modules'))) {
      fs.mkdirSync(path.join(testDir, 'node_modules'));
    }

    // Create a dummy .git directory to avoid warning
    if (!fs.existsSync(path.join(testDir, '.git'))) {
      fs.mkdirSync(path.join(testDir, '.git'));
    }
  });

  afterAll(() => {
    // Cleanup
    if (fs.existsSync(gitignorePath)) fs.unlinkSync(gitignorePath);
    if (fs.existsSync(path.join(testDir, 'package.json'))) fs.unlinkSync(path.join(testDir, 'package.json'));
    if (fs.existsSync(path.join(testDir, 'node_modules'))) fs.rmdirSync(path.join(testDir, 'node_modules'));
    if (fs.existsSync(path.join(testDir, '.git'))) fs.rmdirSync(path.join(testDir, '.git'));
    if (fs.existsSync(testDir)) fs.rmdirSync(testDir);
  });

  it('should generate a .gitignore file using the CLI', () => {
    const output = run(testDir);

    // Expect output to contain generated logs
    expect(output).toContain('[gign] generated at');

    // Verify the .gitignore was actually created
    expect(fs.existsSync(gitignorePath)).toBe(true);

    const gitignoreContent = fs.readFileSync(gitignorePath, 'utf8');

    // node_modules is ignored by default via manual tags in project.js matching node tag
    expect(gitignoreContent).toContain('node_modules');
  });

  it('should print usage when path is not provided', () => {
    expect.assertions(2);
    try {
      run();
    } catch (err: unknown) {
      expect(err).toHaveProperty('stdout');
      expect((err as { stdout: string }).stdout).toContain('[gign] use "gign <path>"');
    }
  });

  it('answers --help and --version instead of treating them as a folder', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
    for (const flag of ['--help', '-h']) {
      expect(run(flag)).toContain('[gign] use "gign <path>"');
    }
    for (const flag of ['--version', '-v']) {
      expect(run(flag).trim()).toBe(pkg.version);
    }
  });

  it('should exit with code 1 when the directory does not exist', () => {
    expect.assertions(1);
    try {
      run(path.join(__dirname, 'does-not-exist'));
    } catch (err: unknown) {
      expect((err as { status: number }).status).toBe(1);
    }
  });
});
