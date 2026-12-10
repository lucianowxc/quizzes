const QuizCore = (() => {
    const formats = {
        points: typeof module !== 'undefined' && module.exports ? require('./quiz-points.js') : QuizPorPontos,
        axes: typeof module !== 'undefined' && module.exports ? require('./quiz-axes.js') : QuizPorEixos
    };

    return {
        getQuizType(data) {
            const type = data?.type;
            if (type === undefined || type === 'points') return 'points';
            if (type === 'axes') return 'axes';
            throw new Error(`Tipo de quiz não suportado: ${String(type)}.`);
        },

        createQuiz(data) {
            const Quiz = formats[this.getQuizType(data)];
            return new Quiz(data);
        },

        parseQuizJson(contents) {
            const data = JSON.parse(contents);
            this.createQuiz(data).validate();
            return data;
        },

        generateQuestionIds(data) {
            data.questions.forEach((question, index) => {
                if (!question.id) question.id = `q${index}`;
            });
        },

        getQuestionIndexById(data, id) {
            return data.questions.findIndex(question => question.id === id);
        },

        hasBranching(data) {
            return data.questions.some(question =>
                question.answers.some(answer => answer.nextQuestion)
            );
        },

        getProgress(data, currentQuestionIndex, questionHistory) {
            const branching = this.hasBranching(data);
            const number = branching ? questionHistory.length + 1 : currentQuestionIndex + 1;
            const text = branching
                ? `Pergunta ${number} · ${questionHistory.length} respondidas`
                : `Pergunta ${number} de ${data.questions.length}`;
            return { number, text };
        },

        selectAnswer(data, currentQuestionIndex, answerIndex, selectedAnswers, questionHistory) {
            selectedAnswers[currentQuestionIndex] = answerIndex;
            questionHistory.push(currentQuestionIndex);
            const activePath = new Set(questionHistory);
            selectedAnswers.forEach((selectedAnswer, questionIndex) => {
                if (selectedAnswer !== undefined && !activePath.has(questionIndex)) {
                    delete selectedAnswers[questionIndex];
                }
            });

            const answer = data.questions[currentQuestionIndex].answers[answerIndex];
            const nextIndex = answer.nextQuestion
                ? this.getQuestionIndexById(data, answer.nextQuestion)
                : -1;
            return {
                answer,
                nextQuestionIndex: nextIndex === -1 ? currentQuestionIndex + 1 : nextIndex
            };
        },

        previousQuestion(selectedAnswers, questionHistory) {
            if (!questionHistory.length) return null;
            const questionIndex = questionHistory.pop();
            delete selectedAnswers[questionIndex];
            return questionIndex;
        }
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QuizCore;
