const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

test('workflow de PR compara com o commit-base e aceita uma lista vazia', () => {
    const workflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/validate-quizzes.yml'), 'utf8');
    const job = workflow.split('  validate-quizlist:')[0];
    assert.match(job, /uses: actions\/checkout@v4\s+with:\s+fetch-depth: 0/);
    const match = job.match(/- name: 🔍 Validar quizzes modificados\s+run: \|\r?\n([\s\S]*)$/);
    assert.ok(match);
    const script = match[1].split(/\r?\n/).map(line => line.slice(10)).join('\n');
    const autoAdd = workflow.match(/- name: ➕ Auto-adicionar novos quizzes\s+run: \|\r?\n([\s\S]*?)(?=\r?\n      - name:)/);
    assert.ok(autoAdd);
    const autoAddScript = autoAdd[1].split(/\r?\n/).map(line => line.slice(10)).join('\n');
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-workflow-'));
    const repository = path.join(directory, 'repo');
    const checkout = path.join(directory, 'checkout');
    fs.mkdirSync(repository);
    const run = (command, args, cwd = repository) => {
        const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
        return result.stdout.trim();
    };

    try {
        run('git', ['init', '-q']);
        run('git', ['config', 'user.email', 'test@example.com']);
        run('git', ['config', 'user.name', 'Test']);
        fs.mkdirSync(path.join(repository, 'quizzes'));
        fs.mkdirSync(path.join(repository, 'tools'));
        fs.writeFileSync(path.join(repository, 'tools/validate-quiz.js'), 'process.exit(0);\n');
        fs.writeFileSync(path.join(repository, 'tools/auto-add-quiz.js'), 'console.log(process.argv[2]);\n');
        fs.writeFileSync(path.join(repository, 'quizList.json'), '{}\n');
        run('git', ['add', '.']);
        run('git', ['commit', '-qm', 'base']);
        const base = run('git', ['rev-parse', 'HEAD']);
        fs.writeFileSync(path.join(repository, 'quizzes/quizTeste.json'), '{}\n');
        run('git', ['add', '.']);
        run('git', ['commit', '-qm', 'quiz']);
        const quizCommit = run('git', ['rev-parse', 'HEAD']);
        fs.writeFileSync(path.join(repository, 'quizList.json'), '{"quizzes":[]}\n');
        run('git', ['add', '.']);
        run('git', ['commit', '-qm', 'catalogue']);
        run('git', ['clone', '-q', '--depth', '1', `file://${repository}`, checkout], directory);
        run('git', ['fetch', '-q', '--unshallow'], checkout);

        const execute = (command, sha) => spawnSync('bash', ['-eo', 'pipefail', '-c',
            command.replaceAll('${{ github.event_name }}', 'pull_request')
                .replaceAll('${{ github.event.pull_request.base.sha }}', sha)
        ], { cwd: checkout, encoding: 'utf8' });
        const changed = execute(script, base);
        assert.equal(changed.status, 0, changed.stderr);
        assert.match(changed.stdout, /quizzes\/quizTeste\.json passou na validação/);
        const empty = execute(script, quizCommit);
        assert.equal(empty.status, 0, empty.stderr);
        assert.match(empty.stdout, /Nenhum arquivo de quiz foi modificado/);
        const missing = execute(script, '0123456789012345678901234567890123456789');
        assert.notEqual(missing.status, 0);
        assert.match(missing.stderr, /bad object/);
        const added = execute(autoAddScript, base);
        assert.equal(added.status, 0, added.stderr);
        assert.match(added.stdout, /quizzes\/quizTeste\.json/);
        const noAdded = execute(autoAddScript, quizCommit);
        assert.equal(noAdded.status, 0, noAdded.stderr);
        assert.match(noAdded.stdout, /Nenhum novo quiz detectado/);
        const badBase = execute(autoAddScript, '0123456789012345678901234567890123456789');
        assert.notEqual(badBase.status, 0);
        assert.match(badBase.stderr, /bad object/);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
