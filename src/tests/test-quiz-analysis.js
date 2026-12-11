const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');
const QuizAnalysis = require('../quiz-analysis.js');

const clone = value => JSON.parse(JSON.stringify(value));
const pointsQuiz = {
    title: 'Pontos',
    descriptions: { a: { title: 'A' }, b: { title: 'B' } },
    questions: [{
        question: 'Escolha',
        answers: [
            { text: 'Um', points: { a: 0.1 } },
            { text: 'Dois', points: { a: 0.1 } },
            { text: 'Três', points: { a: 0.1 } },
            { text: 'Quatro', points: { b: 1 } }
        ]
    }]
};

test('analisa caminhos reais com saltos para frente e para trás sem respostas de outros caminhos', () => {
    const data = {
        title: 'Ramos',
        descriptions: { a: { title: 'A' }, b: { title: 'B' } },
        questions: [
            { id: 'inicio', question: 'Início', answers: [
                { text: 'Salta', points: {}, nextQuestion: 'terceira' },
                { text: 'Segue', points: {} }
            ] },
            { id: 'segunda', question: 'Segunda', answers: [
                { text: 'Vai ao fim', points: { b: 1 }, nextQuestion: 'fim' }
            ] },
            { id: 'terceira', question: 'Terceira', answers: [
                { text: 'Volta', points: { a: 2 }, nextQuestion: 'segunda' }
            ] },
            { id: 'fim', question: 'Fim', answers: [{ text: 'Fim', points: {} }] }
        ]
    };
    const paths = QuizAnalysis.enumeratePaths(data);
    assert.deepEqual(paths.map(item => item.indices), [[0, 2, 1, 3], [0, 1, 3]]);
    assert.equal(paths[1].answers[2], undefined);
    assert.deepEqual(QuizAnalysis.analyze(data, paths).counts, { a: 1, b: 1 });
    data.questions[3].answers[0].nextQuestion = 'inicio';
    assert.throws(() => QuizAnalysis.enumeratePaths(data), /ciclos/);
});

test('análise usa desempate real e identifica resultados que recebem pontos mas nunca vencem', () => {
    const data = clone(pointsQuiz);
    data.questions[0].answers = [{ text: 'Empate', points: { b: 1, a: 1 } }];
    const result = QuizAnalysis.analyze(data);
    assert.deepEqual(result.counts, { a: 1, b: 0 });
    assert.deepEqual(result.missing, ['b']);
});

test('caminhos que voltam somam na mesma ordem da interface principal', () => {
    const data = {
        title: 'Ordem',
        descriptions: { b: { title: 'B' }, a: { title: 'A' } },
        questions: [
            { question: 'Início', answers: [{ text: 'Salta', points: { a: 0.3, b: 0.1 }, nextQuestion: 'q2' }] },
            { question: 'Segunda', answers: [{ text: 'Fim', points: { a: -0.3 }, nextQuestion: 'q3' }] },
            { question: 'Terceira', answers: [{ text: 'Volta', points: { a: 0.1 }, nextQuestion: 'q1' }] },
            { question: 'Fim', answers: [{ text: 'Fim', points: {} }] }
        ]
    };
    assert.deepEqual(QuizAnalysis.analyze(data).counts, { b: 1, a: 0 });
});

test('limita explicitamente a enumeração de caminhos', () => {
    const data = clone(pointsQuiz);
    data.questions = Array.from({ length: 15 }, () => ({
        question: 'Escolha',
        answers: [{ text: 'A', points: {} }, { text: 'B', points: {} }]
    }));
    assert.throws(() => QuizAnalysis.analyze(data), /limite de 20000 caminhos/);
});

test('cobertura só usa amostra quando excede 20.000 caminhos finais', () => {
    const data = clone(pointsQuiz);
    data.questions = [20, 20, 25, 2].map(count => ({
        question: 'Escolha',
        answers: Array.from({ length: count }, () => ({ text: 'Resposta', points: {} }))
    }));
    const exact = QuizAnalysis.analyzeCoverage(data, { allowSampling: true });
    assert.equal(exact.sampled, false);
    assert.equal(exact.total, 20000);
    data.questions[3].answers[1].points = { b: 1 };
    data.questions.unshift({
        question: 'Início',
        answers: [{ text: 'Atalho', points: {}, nextQuestion: 'q5' }, { text: 'Segue', points: {} }]
    });
    data.questions.push({ question: 'Fim', answers: [{ text: 'Fim', points: {} }] });
    const sampled = QuizAnalysis.analyzeCoverage(data, { allowSampling: true });
    assert.equal(sampled.sampled, true);
    assert.equal(sampled.total, 2000);
    assert.deepEqual(sampled.missing, []);
    assert.deepEqual(QuizAnalysis.analyzeCoverage(data, { allowSampling: true }), sampled);
});

test('rebalanceamento pode amostrar caminhos grandes sem mudar a análise exata', () => {
    const data = clone(pointsQuiz);
    data.questions = Array.from({ length: 16 }, (_, index) => ({
        question: `Pergunta ${index}`,
        answers: index === 0
            ? [{ text: 'Salta', points: { b: 1 }, nextQuestion: 'q15' }, { text: 'Segue', points: { a: 1 } }]
            : [{ text: 'Um', points: {} }, { text: 'Dois', points: {} }]
    }));
    assert.throws(() => QuizAnalysis.rebalance(data), /limite de 20000 caminhos/);
    const run = () => {
        let stop = false;
        return QuizAnalysis.rebalance(data, {
            allowSampling: true,
            shouldStop: () => stop,
            onProgress: () => { stop = true; }
        });
    };
    const result = run();
    assert.equal(result.sampled, true);
    assert.equal(result.timedOut, true);
    assert.equal(result.before.total, 2000);
    assert.ok(result.before.counts.b <= 5, 'caminhos finais devem ter pesos iguais, mesmo com saltos');
    assert.deepEqual(run().before.counts, result.before.counts);
});

test('amostragem não oculta ciclos mesmo fora dos primeiros caminhos', () => {
    const data = clone(pointsQuiz);
    data.questions = Array.from({ length: 16 }, () => ({
        question: 'Escolha',
        answers: [{ text: 'Um', points: {} }, { text: 'Dois', points: {} }]
    }));
    data.questions[0].answers[1].nextQuestion = 'q0';
    assert.throws(() => QuizAnalysis.rebalance(data, { allowSampling: true }), /ciclos/);
});

test('uma melhoria amostrada pode ser oferecida com resultados não observados', () => {
    const data = clone(pointsQuiz);
    data.descriptions.c = { title: 'C' };
    data.questions[0].answers.forEach(answer => { answer.points.c = -100; });
    data.questions.push(...Array.from({ length: 14 }, () => ({
        question: 'Escolha',
        answers: [{ text: 'Um', points: {} }, { text: 'Dois', points: {} }]
    })));
    let stop = false;
    const result = QuizAnalysis.rebalance(data, {
        allowSampling: true,
        shouldStop: () => stop,
        onProgress: evaluations => { if (evaluations >= 30) stop = true; }
    });
    assert.equal(result.status, 'changed');
    assert.equal(result.sampled, true);
    assert.deepEqual(result.after.missing, ['c']);
    assert.ok(result.after.imbalance < result.before.imbalance);
});

test('quizzes por eixos também usam amostragem e respeitam a interrupção', () => {
    const data = clone(require('../../quizzes/quizEstiloAventura.json'));
    const originalQuestions = clone(data.questions);
    data.questions = Array.from({ length: 15 }, (_, index) =>
        clone(originalQuestions[index % originalQuestions.length]));
    let stop = false;
    const result = QuizAnalysis.rebalance(data, {
        allowSampling: true,
        shouldStop: () => stop,
        onProgress: () => { stop = true; }
    });
    assert.equal(result.sampled, true);
    assert.equal(result.timedOut, true);
    assert.equal(result.before.total, 2000);
    assert.equal(result.after.total, 2000);
});

test('rebalanceamento de pontos é determinístico, melhora a distribuição e não modifica a entrada', () => {
    const data = clone(pointsQuiz);
    const original = JSON.stringify(data);
    const result = QuizAnalysis.rebalance(data);
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.before.counts, { a: 3, b: 1 });
    assert.deepEqual(result.after.counts, { a: 2, b: 2 });
    assert.deepEqual(QuizAnalysis.analyze(result.quiz).counts, result.after.counts);
    assert.deepEqual(QuizAnalysis.rebalance(data).quiz, result.quiz);
    assert.equal(JSON.stringify(data), original);
    for (let i = 0; i < data.questions[0].answers.length; i++) {
        for (const [key, value] of Object.entries(result.quiz.questions[0].answers[i].points)) {
            assert.ok(Math.abs(value - (data.questions[0].answers[i].points[key] || 0)) <= 0.2000000001);
        }
    }
});

test('busca híbrida de pontos recupera cobertura em um platô e conserva a melhor proposta', () => {
    const data = {
        title: 'Platô',
        descriptions: { a: { title: 'A' }, b: { title: 'B' }, c: { title: 'C' } },
        questions: [
            { question: 'Um', answers: [
                { text: 'A', points: { a: 0.6, b: 0.7, c: 0.8 } },
                { text: 'B', points: { a: 0.1, b: 0.7, c: 0.3 } }
            ] },
            { question: 'Dois', answers: [
                { text: 'A', points: { a: 0.2, b: 0.7, c: 0 } },
                { text: 'B', points: { a: 0.1, b: 0.6, c: 0.7 } }
            ] },
            { question: 'Três', answers: [
                { text: 'A', points: { a: 0.5, b: 0.8, c: 0.4 } },
                { text: 'B', points: { a: 0.2, b: 0.4, c: 0.2 } }
            ] }
        ]
    };
    const original = clone(data);
    const result = QuizAnalysis.rebalance(data);
    assert.deepEqual(result.before.counts, { a: 0, b: 7, c: 1 });
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.after.counts, { a: 2, b: 3, c: 3 });
    assert.deepEqual(QuizAnalysis.analyze(result.quiz).counts, result.after.counts);
    assert.deepEqual(QuizAnalysis.rebalance(data).quiz, result.quiz);
    assert.deepEqual(data, original);
    for (let i = 0; i < data.questions.length; i++) {
        for (let j = 0; j < data.questions[i].answers.length; j++) {
            const before = data.questions[i].answers[j].points;
            const after = result.quiz.questions[i].answers[j].points;
            for (const [key, value] of Object.entries(after)) {
                assert.ok(Math.abs(value - (before[key] ?? 0)) <= 0.2000000001);
                assert.ok((before[key] ?? 0) < 0 ? value <= 0 : value >= 0);
            }
        }
    }
});

test('rebalanceamento de pontos preserva o sinal de contribuições negativas', () => {
    const data = clone(pointsQuiz);
    data.questions[0].answers[0].points.b = -0.1;
    const result = QuizAnalysis.rebalance(data);
    assert.equal(result.status, 'changed');
    const adjusted = result.quiz.questions[0].answers[0].points.b;
    assert.ok(adjusted <= 0);
    assert.ok(Math.abs(adjusted + 0.1) <= 0.2000000001);
});

test('rebalanceamento por eixos mantém cobertura, limites e contribuições omitidas', () => {
    const data = require('../../quizzes/quizEstiloAventura.json');
    const original = JSON.stringify(data);
    const result = QuizAnalysis.rebalance(data);
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.before.counts, { explorador: 4, companheiro: 7, contemplativo: 5 });
    assert.ok(result.after.missing.length === 0);
    assert.equal(Object.values(result.after.counts).reduce((sum, count) => sum + count, 0), 16);
    assert.deepEqual(QuizAnalysis.analyze(result.quiz).counts, result.after.counts);
    assert.equal(JSON.stringify(data), original);
    data.questions.forEach((question, i) => question.answers.forEach((answer, j) => {
        const adjusted = result.quiz.questions[i].answers[j].axes || {};
        assert.deepEqual(Object.keys(adjusted), Object.keys(answer.axes || {}));
        for (const [key, value] of Object.entries(adjusted)) {
            assert.ok(Math.abs(value) <= 1);
            assert.ok(Math.abs(value - answer.axes[key]) <= 0.2000000001);
        }
    }));
});

test('progresso da busca informa avaliações para quizzes por pontos e por eixos', () => {
    for (const data of [pointsQuiz, require('../../quizzes/quizEstiloAventura.json')]) {
        const updates = [];
        const result = QuizAnalysis.rebalance(data, {
            onProgress: (evaluations, maxEvaluations) => updates.push({ evaluations, maxEvaluations })
        });
        assert.ok(updates.length > 0);
        assert.ok(updates.every(update =>
            update.evaluations > 0 && update.evaluations <= result.evaluations &&
            update.maxEvaluations === result.maxEvaluations
        ));
        assert.deepEqual(result.after.counts, QuizAnalysis.rebalance(data).after.counts);
    }
});

test('reescalamento por eixos amplia os valores após o rebalanceamento', () => {
    const data = require('../../quizzes/quizEstiloAventura.json');
    const original = JSON.stringify(data);
    const result = QuizAnalysis.rebalance(data, { rescaleAxes: true });
    assert.equal(result.status, 'changed');
    assert.deepEqual(QuizAnalysis.analyze(result.quiz).missing, []);
    assert.equal(JSON.stringify(data), original);
    for (const question of result.quiz.questions) {
        for (const answer of question.answers) {
            for (const value of Object.values(answer.axes || {})) {
                assert.ok(Math.abs(value) <= 1);
            }
        }
    }
    for (const axis of Object.keys(result.quiz.axes)) {
        let maxAbsolute = 0;
        for (const question of result.quiz.questions) {
            for (const answer of question.answers) {
                if (Object.hasOwn(answer.axes || {}, axis)) {
                    maxAbsolute = Math.max(maxAbsolute, Math.abs(answer.axes[axis]));
                }
            }
        }
        for (const description of Object.values(result.quiz.descriptions)) {
            maxAbsolute = Math.max(maxAbsolute, Math.abs(description.position[axis]));
        }
        assert.equal(maxAbsolute, 1);
    }
});

test('todos os personagens do novo quiz de The Office são alcançáveis', () => {
    const data = require('../../quizzes/quizTheOfficeEixos.json');
    assert.deepEqual(QuizAnalysis.analyze(data).missing, []);
});

test('não oferece proposta quando a busca não alcança todos os resultados ou não melhora', () => {
    const data = clone(pointsQuiz);
    data.questions[0].answers.forEach(answer => { answer.points = { a: 5, b: 0.1 }; });
    const original = JSON.stringify(data);
    const missing = QuizAnalysis.rebalance(data);
    assert.equal(missing.status, 'not_found');
    assert.equal(missing.quiz, undefined);
    assert.deepEqual(missing.after.missing, ['b']);
    assert.equal(JSON.stringify(data), original);

    data.questions[0].answers = [
        { text: 'A', points: { a: 1 } },
        { text: 'B', points: { b: 1 } }
    ];
    assert.equal(QuizAnalysis.rebalance(data).status, 'unchanged');
    data.descriptions.c = { title: 'C' };
    assert.throws(() => QuizAnalysis.rebalance(data), /menos caminhos finais/);
});

test('rebalanceamento pode recuperar um resultado inicialmente inalcançável', () => {
    const data = clone(pointsQuiz);
    data.questions[0].answers[3].points = { a: 0.1 };
    const result = QuizAnalysis.rebalance(data);
    assert.deepEqual(result.before.counts, { a: 4, b: 0 });
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.after.counts, { a: 2, b: 2 });
});

test('CLI só grava proposta alcançável e rejeita caminhos fora de quizzes', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-rebalance-'));
    const cli = path.join(__dirname, '../../tools/rebalance-quiz.js');
    try {
        fs.mkdirSync(path.join(directory, 'quizzes'));
        const file = path.join(directory, 'quizzes/teste.json');
        fs.writeFileSync(file, JSON.stringify(pointsQuiz));
        const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: directory, encoding: 'utf8' });
        assert.equal(run('quizzes/../teste.json', '--write').status, 1);
        fs.symlinkSync(file, path.join(directory, 'quizzes/link.json'));
        assert.equal(run('quizzes/link.json', '--write').status, 1);
        assert.equal(run('quizzes/teste.json').status, 0);
        assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), pointsQuiz);
        const write = run('quizzes/teste.json', '--write');
        assert.equal(write.status, 0, write.stderr);
        assert.deepEqual(QuizAnalysis.analyze(JSON.parse(fs.readFileSync(file, 'utf8'))).counts, { a: 2, b: 2 });
        const axesFile = path.join(__dirname, '../../quizzes/quizEstiloAventura.json');
        const originalAxes = fs.readFileSync(axesFile, 'utf8');
        fs.writeFileSync(file, originalAxes);
        assert.equal(run('quizzes/teste.json', '--write').status, 0);
        const updatedAxes = fs.readFileSync(file, 'utf8');
        const beforeLines = originalAxes.split('\n');
        const afterLines = updatedAxes.split('\n');
        assert.equal(afterLines.length, beforeLines.length);
        assert.ok(beforeLines.some((line, index) => line !== afterLines[index]));
        assert.deepEqual(QuizAnalysis.analyze(JSON.parse(updatedAxes)).missing, []);
        const impossible = clone(pointsQuiz);
        impossible.questions[0].answers.forEach(answer => { answer.points = { a: 5, b: 0 }; });
        fs.writeFileSync(file, JSON.stringify(impossible));
        assert.equal(run('quizzes/teste.json', '--write').status, 1);
        assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), impossible);

        impossible.questions = Array.from({ length: 3 }, (_, index) => ({
            question: `Pergunta ${index}`,
            answers: [{ text: 'Resposta', points: { a: 1, b: 0.5 } }]
        }));
        impossible.descriptions.a.emoji = 'A';
        impossible.descriptions.b.emoji = 'B';
        fs.writeFileSync(file, JSON.stringify(impossible));
        const validator = path.join(__dirname, '../../tools/validate-quiz.js');
        const coverage = spawnSync(process.execPath, [validator, file, '--check-coverage'], { encoding: 'utf8' });
        assert.equal(coverage.status, 1);
        assert.match(coverage.stdout, /Resultado "b" é inalcançável/);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
