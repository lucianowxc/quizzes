const QuizLoader = {
    async fetchJson(file) {
        const response = await fetch(file);
        if (!response.ok) throw new Error('Network response was not ok');
        return response.json();
    },

    async fetchQuiz(file) {
        const data = await this.fetchJson(file);
        if (QuizCore.getQuizType(data) === 'axes') QuizCore.createQuiz(data).validate();
        return data;
    }
};
