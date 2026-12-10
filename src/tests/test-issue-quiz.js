const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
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
