#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');
const QuizAnalysis = require('../src/quiz-analysis.js');

function updateAnswerObjects(source, original, updated) {
    let position = 0;
    const replacements = [];
    const skipWhitespace = () => { while (/\s/.test(source[position] || '') && position < source.length) position++; };
    const readString = () => {
        const start = position++;
        while (position < source.length) {
            if (source[position] === '\\') position += 2;
            else if (source[position++] === '"') break;
        }
        return JSON.parse(source.slice(start, position));
    };
    const readValue = keys => {
        skipWhitespace();
        const start = position;
        if (source[position] === '{') {
            position++;
            skipWhitespace();
            while (source[position] !== '}') {
                const key = readString();
                skipWhitespace();
                position++;
                readValue([...keys, key]);
                skipWhitespace();
                if (source[position] === ',') { position++; skipWhitespace(); }
                else break;
            }
            position++;
            if (keys.length === 5 && keys[0] === 'questions' && keys[2] === 'answers' &&
                (keys[4] === 'axes' || keys[4] === 'points')) {
                const before = original.questions[keys[1]].answers[keys[3]][keys[4]];
                const after = updated.questions[keys[1]].answers[keys[3]][keys[4]];
                if (JSON.stringify(before) !== JSON.stringify(after)) {
                    replacements.push({ start, end: position, text: JSON.stringify(after) });
                }
            } else if (keys.length === 3 && keys[0] === 'descriptions' && keys[2] === 'position') {
                const before = original.descriptions[keys[1]].position;
                const after = updated.descriptions[keys[1]].position;
                if (JSON.stringify(before) !== JSON.stringify(after)) {
                    replacements.push({ start, end: position, text: JSON.stringify(after) });
                }
            }
        } else if (source[position] === '[') {
            position++;
            skipWhitespace();
            let index = 0;
            while (source[position] !== ']') {
                readValue([...keys, index++]);
                skipWhitespace();
                if (source[position] === ',') { position++; skipWhitespace(); }
                else break;
            }
            position++;
        } else if (source[position] === '"') {
            readString();
        } else {
            while (position < source.length && !/[\s,\]}]/.test(source[position])) position++;
        }
    };
    readValue([]);
    let output = source;
    for (const replacement of replacements.reverse()) {
        output = output.slice(0, replacement.start) + replacement.text + output.slice(replacement.end);
    }
    if (JSON.stringify(JSON.parse(output)) !== JSON.stringify(updated)) {
        throw new Error('Não foi possível preservar o formato do arquivo; nada foi gravado.');
    }
    return output;
}

const [file, ...options] = process.argv.slice(2);
if (!file || !/^quizzes\/[A-Za-z0-9_-]+\.json$/.test(file) ||
    options.some(option => !['--write', '--rescale'].includes(option)) ||
    new Set(options).size !== options.length) {
    console.error('Uso: node tools/rebalance-quiz.js quizzes/nome.json [--write] [--rescale]');
    process.exit(1);
}

try {
    const directory = fs.realpathSync('quizzes');
    if (!fs.lstatSync(file).isFile() || path.dirname(fs.realpathSync(file)) !== directory) {
        throw new Error('O quiz deve ser um arquivo regular dentro de quizzes/.');
    }
    const original = fs.readFileSync(file, 'utf8');
    const quiz = JSON.parse(original);
    const result = QuizAnalysis.rebalance(quiz, { rescaleAxes: options.includes('--rescale') });
    console.log(`Caminhos finais: ${result.before.total} (não são probabilidades de respostas reais)`);
    console.log(result.status === 'not_found'
        ? 'Resultado: antes → melhor tentativa (não gravada)'
        : 'Resultado: antes → depois');
    for (const key of Object.keys(quiz.descriptions)) {
        console.log(`${key}: ${result.before.counts[key]} → ${result.after.counts[key]}`);
    }
    console.log(`Avaliações: ${result.evaluations}/${result.maxEvaluations}` +
        (result.evaluations === result.maxEvaluations ? ' (limite atingido)' : ''));
    if (result.status === 'not_found') {
        console.error('Busca limitada: não foi encontrada uma proposta com todos os resultados alcançáveis; nada foi gravado.');
        process.exitCode = 1;
    } else if (result.status === 'unchanged') {
        console.log('Nenhuma melhoria encontrada; nada foi gravado.');
    } else if (options.includes('--write')) {
        if (fs.readFileSync(file, 'utf8') !== original) throw new Error('O arquivo mudou durante a análise; nada foi gravado.');
        fs.writeFileSync(file, updateAnswerObjects(original, quiz, result.quiz));
        console.log('Proposta gravada para revisão.');
    } else {
        console.log('Prévia apenas; use --write para gravar a proposta.');
    }
} catch (error) {
    console.error(`Não foi possível rebalancear: ${error.message}`);
    process.exitCode = 1;
}
