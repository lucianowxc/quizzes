const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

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
