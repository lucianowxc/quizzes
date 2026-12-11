const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parseIssueQuiz, importIssueQuiz } = require('../../tools/import-issue-quiz.js');

function issueBody() {
    return `### Nome do arquivo

\`quizTeste.json\`

### Descrição do catálogo

Descubra seu resultado neste teste!

### JSON do quiz

\`\`\`json
{
  "title": "Quiz de Teste",
  "subtitle": "Um teste",
  "questions": [
    {
      "question": "Pergunta?",
      "answers": [
        { "text": "Resposta", "points": { "a": 1 } }
      ]
    }
  ],
  "descriptions": {
    "a": {
      "title": "Resultado",
      "emoji": "✅",
      "subtitle": "Um resultado",
      "text": "Descrição"
    }
  }
}
\`\`\`
`;
}

test('parser aceita o formato de issue form', () => {
    const imported = parseIssueQuiz(issueBody());
    assert.equal(imported.filename, 'quizTeste.json');
    assert.equal(imported.description, 'Descubra seu resultado neste teste!');
    assert.equal(imported.quiz.title, 'Quiz de Teste');
});

test('importador grava quiz e entrada no catálogo', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-issue-'));
    fs.mkdirSync(path.join(directory, 'quizzes'));
    fs.writeFileSync(path.join(directory, 'quizList.json'), JSON.stringify({ quizzes: [] }));

    const imported = importIssueQuiz(issueBody(), directory);
    assert.equal(imported.filename, 'quizTeste.json');
    assert.ok(fs.existsSync(path.join(directory, 'quizzes', 'quizTeste.json')));

    const list = JSON.parse(fs.readFileSync(path.join(directory, 'quizList.json'), 'utf8'));
    assert.deepEqual(list.quizzes, [{
        name: 'Quiz de Teste',
        file: 'quizzes/quizTeste.json',
        description: 'Descubra seu resultado neste teste!'
    }]);
});

test('importador rejeita nome inseguro e JSON inválido', () => {
    assert.throws(() => parseIssueQuiz(issueBody().replace('quizTeste.json', '../teste.json')),
        /Nome do arquivo inválido/);
    assert.throws(() => parseIssueQuiz(issueBody().replace('"Quiz de Teste"', '"')),
        /JSON inválido/);
});

test('validação da issue usa amostragem apenas acima do limite e relata incertezas', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-coverage-'));
    try {
        const file = path.join(directory, 'quiz.json');
        const report = path.join(directory, 'coverage.json');
        const validator = path.join(__dirname, '../../tools/validate-quiz.js');
        const run = quiz => {
            fs.writeFileSync(file, JSON.stringify(quiz));
            const result = spawnSync(process.execPath, [validator, file, '--check-coverage', '--allow-sampling'], {
                encoding: 'utf8', env: { ...process.env, QUIZ_COVERAGE_REPORT: report }
            });
            return result;
        };
        const quiz = {
            title: 'Teste',
            descriptions: { a: { title: 'A', emoji: 'A' }, b: { title: 'B', emoji: 'B' } },
            questions: Array.from({ length: 3 }, () => ({
                question: 'Pergunta',
                answers: [{ text: 'Resposta', points: { a: 1 } }, { text: 'Outra resposta', points: { b: 1 } }]
            }))
        };
        assert.equal(run(quiz).status, 0);
        assert.deepEqual(JSON.parse(fs.readFileSync(report, 'utf8')), { sampled: false, total: 8, missing: [] });
        quiz.questions.forEach(question => question.answers.forEach(answer => { answer.points = { a: 1 }; }));
        const exact = run(quiz);
        assert.equal(exact.status, 1);
        assert.match(exact.stdout, /Resultado "b" é inalcançável/);

        quiz.questions = Array.from({ length: 15 }, () => structuredClone(quiz.questions[0]));
        const sampled = run(quiz);
        assert.equal(sampled.status, 0);
        assert.match(sampled.stdout, /Resultado "b" não apareceu na amostra/);
        assert.doesNotMatch(sampled.stdout, /inalcançável/);
        assert.deepEqual(JSON.parse(fs.readFileSync(report, 'utf8')), { sampled: true, total: 2000, missing: ['b'] });
        const strict = spawnSync(process.execPath, [validator, file, '--check-coverage'], { encoding: 'utf8' });
        assert.equal(strict.status, 1);
        assert.match(strict.stdout, /limite de 20000 caminhos/);

        quiz.questions[0].answers[1].nextQuestion = 'q0';
        const cyclic = run(quiz);
        assert.equal(cyclic.status, 1);
        assert.match(cyclic.stdout, /ciclos/);

        quiz.questions[0].answers[1].nextQuestion = 'inexistente';
        const invalidBranch = run(quiz);
        assert.equal(invalidBranch.status, 1);
        assert.match(invalidBranch.stdout, /nextQuestion "inexistente" não existe/);

        delete quiz.questions[0].answers[1].nextQuestion;
        quiz.questions[0].id = 'duplicado';
        quiz.questions[1].id = 'duplicado';
        const duplicateId = run(quiz);
        assert.equal(duplicateId.status, 1);
        assert.match(duplicateId.stdout, /ID duplicado/);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test('validação amostrada também funciona para quizzes por eixos', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-axes-coverage-'));
    try {
        const file = path.join(directory, 'quiz.json');
        const report = path.join(directory, 'coverage.json');
        const quiz = JSON.parse(fs.readFileSync(path.join(__dirname, '../../quizzes/quizEstiloAventura.json'), 'utf8'));
        const questions = quiz.questions;
        quiz.questions = Array.from({ length: 15 }, (_, index) => structuredClone(questions[index % questions.length]));
        quiz.questions.forEach(question => { delete question.id; });
        fs.writeFileSync(file, JSON.stringify(quiz));
        const result = spawnSync(process.execPath, [
            path.join(__dirname, '../../tools/validate-quiz.js'), file, '--check-coverage', '--allow-sampling'
        ], { encoding: 'utf8', env: { ...process.env, QUIZ_COVERAGE_REPORT: report } });
        assert.equal(result.status, 0, result.stdout);
        const coverage = JSON.parse(fs.readFileSync(report, 'utf8'));
        assert.equal(coverage.sampled, true);
        assert.equal(coverage.total, 2000);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
