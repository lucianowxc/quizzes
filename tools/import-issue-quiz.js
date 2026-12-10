#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

function extractHeading(body, heading) {
    const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const headingRegex = new RegExp(`^###\\s+${escapedHeading}\\s*$`, 'mi');
    const headingMatch = headingRegex.exec(body);
    if (!headingMatch) return '';
    const contentStart = headingMatch.index + headingMatch[0].length;
    const rest = body.slice(contentStart);
    const nextHeading = /^###\s+/m.exec(rest);
    return (nextHeading ? rest.slice(0, nextHeading.index) : rest).trim();
}

function parseIssueQuiz(body) {
    if (typeof body !== 'string' || !body.trim()) {
        throw new Error('Corpo da issue vazio.');
    }

    const filenameText = extractHeading(body, 'Nome do arquivo');
    const filename = filenameText.replace(/[`*_]/g, '').trim();
    if (!/^quiz[A-Za-z0-9_-]+\.json$/.test(filename)) {
        throw new Error('Nome do arquivo inválido. Use quizNomeDoTema.json.');
    }

    const description = extractHeading(body, 'Descrição do catálogo');
    if (!description) {
        throw new Error('Descrição do catálogo obrigatória.');
    }

    const jsonSection = extractHeading(body, 'JSON do quiz');
    let rawJson = jsonSection.trim();
    const fenced = rawJson.match(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
    if (fenced) rawJson = fenced[1].trim();
    if (!rawJson) {
        throw new Error('JSON do quiz não encontrado.');
    }

    let quiz;
    try {
        quiz = JSON.parse(rawJson);
    } catch (error) {
        throw new Error(`JSON inválido: ${error.message}`);
    }
    if (!quiz || typeof quiz.title !== 'string' || !quiz.title.trim() ||
        !Array.isArray(quiz.questions) || !quiz.questions.length ||
        !quiz.descriptions || typeof quiz.descriptions !== 'object') {
        throw new Error('JSON não possui title, questions e descriptions.');
    }

    return {
        filename,
        description: description.replace(/\r?\n/g, ' ').trim(),
        quiz
    };
}

function importIssueQuiz(body, repositoryRoot = process.cwd()) {
    const imported = parseIssueQuiz(body);
    const quizDirectory = path.join(repositoryRoot, 'quizzes');
    const quizPath = path.join(quizDirectory, imported.filename);
    const quizListPath = path.join(repositoryRoot, 'quizList.json');

    if (!fs.existsSync(quizDirectory)) {
        throw new Error('Diretório quizzes não encontrado.');
    }
    if (!fs.realpathSync(quizDirectory)) {
        throw new Error('Diretório quizzes inválido.');
    }
    if (fs.existsSync(quizPath)) {
        throw new Error(`Já existe um arquivo quizzes/${imported.filename}.`);
    }

    fs.writeFileSync(quizPath, JSON.stringify(imported.quiz, null, 2) + '\n', 'utf8');

    let quizList;
    try {
        quizList = JSON.parse(fs.readFileSync(quizListPath, 'utf8'));
    } catch (error) {
        fs.unlinkSync(quizPath);
        throw new Error(`Não foi possível ler quizList.json: ${error.message}`);
    }
    if (!Array.isArray(quizList.quizzes)) {
        fs.unlinkSync(quizPath);
        throw new Error('quizList.json não possui o array quizzes.');
    }
    if (quizList.quizzes.some(entry => entry.file === `quizzes/${imported.filename}`)) {
        fs.unlinkSync(quizPath);
        throw new Error(`O quiz já existe em quizList.json.`);
    }

    quizList.quizzes.push({
        name: imported.quiz.title,
        file: `quizzes/${imported.filename}`,
        description: imported.description
    });
    fs.writeFileSync(quizListPath, JSON.stringify(quizList, null, 2) + '\n', 'utf8');

    return imported;
}

if (require.main === module) {
    try {
        const imported = importIssueQuiz(process.env.ISSUE_BODY || '', process.cwd());
        const output = process.env.GITHUB_OUTPUT;
        if (output) {
            fs.appendFileSync(output, `quiz_file=quizzes/${imported.filename}\n`);
            fs.appendFileSync(output, `slug=${imported.filename.replace(/\.json$/, '')}\n`);
        }
        console.log(`Quiz importado: quizzes/${imported.filename}`);
    } catch (error) {
        console.error(error.message);
        process.exit(1);
    }
}

module.exports = { extractHeading, parseIssueQuiz, importIssueQuiz };
