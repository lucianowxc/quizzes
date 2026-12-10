const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const source = fs.readFileSync(path.join(__dirname, '../quiz-core.js'), 'utf8');
const QuizCore = vm.runInNewContext(`${source}\nQuizCore;`);

const quiz = {
    title: 'Teste',
    descriptions: { a: { title: 'A' }, b: { title: 'B' } },
    questions: [
        { question: 'Primeira', answers: [{ text: 'Um', points: { a: 1, b: 0.5 } }] },
        { question: 'Segunda', answers: [{ text: 'Dois', points: { a: 10 } }] },
        { question: 'Terceira', answers: [{ text: 'Três', points: { b: 2 } }] }
    ]
};

test('valida quizzes enviados e rejeita pontos para resultados desconhecidos', () => {
    assert.equal(QuizCore.parseQuizJson(JSON.stringify(quiz)).title, 'Teste');

    const invalid = JSON.parse(JSON.stringify(quiz));
    invalid.questions[0].answers[0].points = { desconhecido: 1 };
    assert.throws(() => QuizCore.parseQuizJson(JSON.stringify(invalid)), /estrutura esperada/);
    assert.throws(() => QuizCore.parseQuizJson('{'), { name: 'SyntaxError' });
});

test('soma respostas selecionadas e mantém resultados sem pontos', () => {
    const selected = [0, undefined, 0];
    assert.deepEqual({ ...QuizCore.calculateScores(quiz, selected) }, { a: 1, b: 2.5 });
    assert.deepEqual({ ...QuizCore.calculateScores(quiz, []) }, { a: 0, b: 0 });
});

test('considera somente as perguntas do histórico informado', () => {
    const selected = [0, 0, 0];
    assert.deepEqual({ ...QuizCore.calculateScores(quiz, selected, [0, 2]) }, { a: 1, b: 2.5 });
    assert.deepEqual({ ...QuizCore.calculateScores(quiz, selected, [2, 0, 2]) }, { a: 1, b: 4.5 });
});

const axesQuiz = {
    type: 'axes',
    title: 'Eixos',
    axes: {
        energia: { negative: 'Calmo', positive: 'Intenso' },
        ritmo: { negative: 'Planejado', positive: 'Espontâneo' }
    },
    questions: [
        { id: 'inicio', question: 'Primeira?', answers: [
            { text: 'Um', axes: { energia: 1, ritmo: 0 } },
            { text: 'Dois', axes: { energia: -1, ritmo: 1 } }
        ] },
        { id: 'fim', question: 'Segunda?', answers: [
            { text: 'Três', axes: { energia: -1 } },
            { text: 'Quatro', axes: { energia: 0.5, ritmo: -1 } }
        ] }
    ],
    descriptions: {
        centro: { title: 'Centro', emoji: '🎯', subtitle: 'Equilíbrio', text: 'No centro.', position: { energia: 0, ritmo: 0 } },
        extremo: { title: 'Extremo', emoji: '⚡', subtitle: 'Intenso', text: 'Na ponta.', position: { energia: 1, ritmo: -1 } }
    }
};

test('calcula médias por eixo e ordena resultados pela distância', () => {
    assert.equal(QuizCore.parseQuizJson(JSON.stringify(axesQuiz)).type, 'axes');
    const result = QuizCore.calculateAxisResult(axesQuiz, [0, 0]);
    assert.deepEqual({ ...result.profile }, { energia: 0, ritmo: 0 });
    assert.equal(result.ranking[0].key, 'centro');
    assert.equal(result.ranking[0].distance, 0);
    assert.equal(result.ranking[1].distance, Math.sqrt(2));

    const multipleAxes = QuizCore.calculateAxisResult(axesQuiz, [0, 1]);
    assert.deepEqual({ ...multipleAxes.profile }, { energia: 0.75, ritmo: -0.5 });
    assert.equal(multipleAxes.ranking[0].key, 'extremo');

    const tied = JSON.parse(JSON.stringify(axesQuiz));
    tied.descriptions.extremo.position = { energia: 0, ritmo: 0 };
    assert.deepEqual(Array.from(QuizCore.calculateAxisResult(tied, [0, 0]).ranking, item => item.key), ['centro', 'extremo']);
    assert.throws(() => QuizCore.calculateAxisResult(axesQuiz, []), /Não há respostas para o eixo/);
});

test('rejeita formatos e posições inválidos ou eixos desconhecidos', () => {
    assert.throws(() => QuizCore.validateQuiz({ type: 'outro' }), /Tipo de quiz não suportado/);
    for (const change of [
        data => { data.questions[0].answers[0].axes.energia = 1.1; },
        data => { data.questions[0].answers[0].axes.outro = 0; },
        data => { delete data.descriptions.centro.position.ritmo; },
        data => { delete data.descriptions.centro.text; }
    ]) {
        const invalid = JSON.parse(JSON.stringify(axesQuiz));
        change(invalid);
        assert.throws(() => QuizCore.validateQuiz(invalid), /Quiz por eixos inválido/);
    }
});

test('valida cobertura de eixos em ramificações e rejeita ciclos', () => {
    const branching = JSON.parse(JSON.stringify(axesQuiz));
    branching.questions.splice(1, 0, {
        id: 'meio',
        question: 'Pergunta intermediária?',
        answers: [{ text: 'Resposta', axes: { ritmo: 0.25 } }]
    });
    branching.questions[0].answers[0] = { text: 'Pular', axes: { energia: 1 }, nextQuestion: 'fim' };
    assert.throws(() => QuizCore.validateQuiz(branching), /ritmo.*todos os caminhos/);

    branching.questions[0].answers[0].axes.ritmo = 0;
    QuizCore.validateQuiz(branching);
    const result = QuizCore.calculateAxisResult(branching, [0, 0, 0], [0, 2]);
    assert.deepEqual({ ...result.profile }, { energia: 0, ritmo: 0 });
    branching.questions[2].answers[0].nextQuestion = 'inicio';
    assert.throws(() => QuizCore.validateQuiz(branching), /ciclos/);
});

test('validador aceita quiz por eixos e informa que cobertura ainda não é suportada', () => {
    const validator = path.join(__dirname, '../../tools/validate-quiz.js');
    const file = path.join(__dirname, '../../quizzes/quizEstiloAventura.json');
    const valid = spawnSync(process.execPath, [validator, file], { encoding: 'utf8' });
    assert.equal(valid.status, 0, valid.stdout + valid.stderr);
    const coverage = spawnSync(process.execPath, [validator, file, '--check-coverage'], { encoding: 'utf8' });
    assert.equal(coverage.status, 1);
    assert.match(coverage.stdout, /cobertura.*ainda não oferece suporte/);
});
