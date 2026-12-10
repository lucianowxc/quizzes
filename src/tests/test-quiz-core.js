const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

const QuizCore = require('../quiz-core.js');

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
    assert.deepEqual({ ...QuizCore.createQuiz(quiz).calculate(selected).scores }, { a: 1, b: 2.5 });
    assert.deepEqual({ ...QuizCore.createQuiz(quiz).calculate([]).scores }, { a: 0, b: 0 });
});

test('ordena resultados por pontos preservando a ordem dos empates', () => {
    const result = QuizCore.createQuiz(quiz).calculate([0, undefined, 0]);
    assert.deepEqual(result.ranking, [{ key: 'b', score: 2.5 }, { key: 'a', score: 1 }]);
    assert.deepEqual(QuizCore.createQuiz(quiz).calculate([]).ranking.map(item => item.key), ['a', 'b']);
});

test('considera somente as perguntas do histórico informado', () => {
    const selected = [0, 0, 0];
    assert.deepEqual({ ...QuizCore.createQuiz(quiz).calculate(selected, [0, 2]).scores }, { a: 1, b: 2.5 });
    assert.deepEqual({ ...QuizCore.createQuiz(quiz).calculate(selected, [2, 0, 2]).scores }, { a: 1, b: 4.5 });
});

test('navegação compartilhada preserva ramificações, progresso e histórico', () => {
    const data = {
        questions: [
            { id: 'inicio', answers: [{ nextQuestion: 'fim' }, {}] },
            { answers: [{}] },
            { id: 'fim', answers: [{ nextQuestion: 'inexistente' }] }
        ]
    };
    QuizCore.generateQuestionIds(data);
    const answers = [];
    const history = [];
    assert.deepEqual(QuizCore.getProgress(data, 0, history), { number: 1, text: 'Pergunta 1 · 0 respondidas' });
    assert.equal(QuizCore.selectAnswer(data, 0, 0, answers, history).nextQuestionIndex, 2);
    assert.equal(QuizCore.getProgress(data, 2, history).text, 'Pergunta 2 · 1 respondidas');
    assert.equal(QuizCore.selectAnswer(data, 2, 0, answers, history).nextQuestionIndex, 3);
    assert.equal(QuizCore.previousQuestion(answers, history), 2);
    assert.equal(QuizCore.previousQuestion(answers, history), 0);
    assert.equal(QuizCore.previousQuestion(answers, history), null);
    assert.equal(QuizCore.selectAnswer(data, 0, 1, answers, history).nextQuestionIndex, 1);
    assert.equal(answers[2], undefined);
    assert.deepEqual(history, [0]);
    const linear = { questions: [{ answers: [{}] }] };
    assert.equal(QuizCore.getProgress(linear, 0, []).text, 'Pergunta 1 de 1');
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
    const result = QuizCore.createQuiz(axesQuiz).calculate([0, 0]);
    assert.deepEqual({ ...result.profile }, { energia: 0, ritmo: 0 });
    assert.equal(result.ranking[0].key, 'centro');
    assert.equal(result.ranking[0].distance, 0);
    assert.equal(result.ranking[1].distance, Math.sqrt(2));

    const multipleAxes = QuizCore.createQuiz(axesQuiz).calculate([0, 1]);
    assert.deepEqual({ ...multipleAxes.profile }, { energia: 0.75, ritmo: -0.5 });
    assert.equal(multipleAxes.ranking[0].key, 'extremo');

    const tied = JSON.parse(JSON.stringify(axesQuiz));
    tied.descriptions.extremo.position = { energia: 0, ritmo: 0 };
    assert.deepEqual(Array.from(QuizCore.createQuiz(tied).calculate([0, 0]).ranking, item => item.key), ['centro', 'extremo']);
    assert.throws(() => QuizCore.createQuiz(axesQuiz).calculate([]), /Não há respostas para o eixo/);
});

test('perfil parcial usa zero apenas para eixos sem resposta e mantém a contagem real', () => {
    const instance = QuizCore.createQuiz(axesQuiz);
    const initial = instance.calculatePartial([]);
    assert.deepEqual(initial.profile, { energia: 0, ritmo: 0 });
    assert.deepEqual(initial.counts, { energia: 0, ritmo: 0 });
    assert.equal(initial.ranking[0].key, 'centro');
    assert.equal(initial.ranking[0].distance, 0);

    const omitted = instance.calculatePartial([0, 0], [1]);
    assert.deepEqual(omitted.profile, { energia: -1, ritmo: 0 });
    assert.deepEqual(omitted.counts, { energia: 1, ritmo: 0 });
    assert.throws(() => instance.calculate([0, 0], [1]), /ritmo/);

    const neutral = instance.calculatePartial([0, 0]);
    assert.deepEqual(neutral.profile, { energia: 0, ritmo: 0 });
    assert.deepEqual(neutral.counts, { energia: 2, ritmo: 1 });
    assert.deepEqual(neutral, instance.calculate([0, 0]));
});

test('a fábrica seleciona o formato e oferece o mesmo contrato para ambos', () => {
    for (const [data, answers, type, className] of [
        [quiz, [0, 0, 0], 'points', 'QuizPorPontos'],
        [{ ...quiz, type: 'points' }, [0, 0, 0], 'points', 'QuizPorPontos'],
        [axesQuiz, [0, 0], 'axes', 'QuizPorEixos']
    ]) {
        const instance = QuizCore.createQuiz(data);
        assert.equal(instance.constructor.name, className);
        assert.doesNotThrow(() => instance.validate());
        assert.equal(instance.calculate(answers).type, type);
    }
    assert.throws(() => QuizCore.createQuiz({ type: 'outro' }), /Tipo de quiz não suportado/);
});

test('rejeita formatos e posições inválidos ou eixos desconhecidos', () => {
    assert.throws(() => QuizCore.createQuiz({ type: 'outro' }), /Tipo de quiz não suportado/);
    for (const change of [
        data => { data.questions[0].answers[0].axes.energia = 1.1; },
        data => { data.questions[0].answers[0].axes.outro = 0; },
        data => { delete data.descriptions.centro.position.ritmo; },
        data => { delete data.descriptions.centro.text; }
    ]) {
        const invalid = JSON.parse(JSON.stringify(axesQuiz));
        change(invalid);
        assert.throws(() => QuizCore.createQuiz(invalid).validate(), /Quiz por eixos inválido/);
    }
});

test('valida descrições opcionais completas para as três faixas de um eixo', () => {
    const data = JSON.parse(JSON.stringify(axesQuiz));
    assert.doesNotThrow(() => QuizCore.createQuiz(data).validate());
    data.axes.energia.descriptions = { negative: 'Calmo', neutral: 'Equilibrado', positive: 'Intenso' };
    assert.doesNotThrow(() => QuizCore.createQuiz(data).validate());
    for (const descriptions of [
        null, { negative: 'Calmo', positive: 'Intenso' },
        { negative: 'Calmo', neutral: ' ', positive: 'Intenso' },
        { negative: 'Calmo', neutral: 'Equilibrado', positive: 'Intenso', outro: 'Inválido' }
    ]) {
        data.axes.energia.descriptions = descriptions;
        assert.throws(() => QuizCore.createQuiz(data).validate(), /descrições do eixo "energia"/);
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
    assert.throws(() => QuizCore.createQuiz(branching).validate(), /ritmo.*todos os caminhos/);

    branching.questions[0].answers[0].axes.ritmo = 0;
    QuizCore.createQuiz(branching).validate();
    const result = QuizCore.createQuiz(branching).calculate([0, 0, 0], [0, 2]);
    assert.deepEqual({ ...result.profile }, { energia: 0, ritmo: 0 });
    branching.questions[2].answers[0].nextQuestion = 'inicio';
    assert.throws(() => QuizCore.createQuiz(branching).validate(), /ciclos/);
});

test('validador verifica cobertura real de quiz por eixos', () => {
    const validator = path.join(__dirname, '../../tools/validate-quiz.js');
    const file = path.join(__dirname, '../../quizzes/quizEstiloAventura.json');
    const valid = spawnSync(process.execPath, [validator, file], { encoding: 'utf8' });
    assert.equal(valid.status, 0, valid.stdout + valid.stderr);
    const coverage = spawnSync(process.execPath, [validator, file, '--check-coverage'], { encoding: 'utf8' });
    assert.equal(coverage.status, 0, coverage.stdout + coverage.stderr);
    assert.match(coverage.stdout, /Todos os resultados são alcançáveis em 16 caminhos/);
});
