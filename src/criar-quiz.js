const guide = document.getElementById('creation-guide');
const guideStatus = document.getElementById('guide-status');
const jsonInput = document.getElementById('quiz-json');
const quizStatus = document.getElementById('quiz-status');
const issueStatus = document.getElementById('issue-status');

async function copyText(text, input, status, success) {
    try {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
            throw new Error('área de transferência indisponível');
        }
        await navigator.clipboard.writeText(text);
        status.textContent = success;
    } catch (error) {
        input.focus();
        input.select();
        status.textContent = `Não foi possível copiar: ${error.message}. O texto foi selecionado; copie manualmente.`;
    }
}

function validateQuiz() {
    try {
        const quiz = QuizCore.parseQuizJson(jsonInput.value);
        if (!quiz.title.trim()) throw new Error('Informe um título para o quiz.');
        quizStatus.textContent = 'Estrutura básica válida. A cobertura e o conteúdo ainda precisam de revisão.';
        return true;
    } catch (error) {
        quizStatus.textContent = `Não foi possível validar o quiz: ${error.message}`;
        return false;
    }
}

async function loadGuide() {
    try {
        const response = await fetch('prompts.md');
        if (!response.ok) throw new Error(`erro HTTP ${response.status}`);
        const text = await response.text();
        if (!text.trim()) throw new Error('o roteiro está vazio');
        guide.value = text;
        document.getElementById('copy-guide').disabled = false;
    } catch (error) {
        guide.value = '';
        guideStatus.textContent = `Não foi possível carregar o roteiro: ${error.message}. Use o link para consultá-lo no GitHub.`;
    }
}

document.getElementById('copy-guide').addEventListener('click', () =>
    copyText(guide.value, guide, guideStatus, 'Roteiro copiado.'));
document.getElementById('validate-quiz').addEventListener('click', validateQuiz);
jsonInput.addEventListener('input', () => {
    quizStatus.textContent = '';
    issueStatus.textContent = '';
});
document.getElementById('copy-json').addEventListener('click', () => {
    if (validateQuiz()) copyText(jsonInput.value, jsonInput, issueStatus, 'JSON copiado. Cole-o no formulário do GitHub.');
});
document.getElementById('issue-form').addEventListener('submit', event => {
    if (!validateQuiz()) {
        event.preventDefault();
        issueStatus.textContent = 'Corrija o JSON antes de abrir o formulário.';
        jsonInput.focus();
        return;
    }
    const description = document.getElementById('quiz-description');
    if (!description.value.trim()) {
        event.preventDefault();
        issueStatus.textContent = 'Informe uma descrição para o catálogo.';
        description.focus();
        return;
    }
    issueStatus.textContent = 'Formulário aberto em outra aba. Copie e cole o JSON antes de enviar a issue.';
});

loadGuide();
