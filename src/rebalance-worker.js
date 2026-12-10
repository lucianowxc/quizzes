importScripts('quiz-points.js', 'quiz-axes.js', 'quiz-core.js', 'quiz-analysis.js');

self.onmessage = event => {
    try {
        const { quiz, timeLimitMs } = event.data;
        const deadline = performance.now() + Math.max(1, timeLimitMs - 250);
        const result = QuizAnalysis.rebalance(quiz, {
            allowSampling: true,
            shouldStop: () => performance.now() >= deadline,
            onProgress: (evaluations, maxEvaluations) => {
                self.postMessage({ type: 'progress', evaluations, maxEvaluations });
            }
        });
        self.postMessage({ type: 'result', result });
    } catch (error) {
        self.postMessage({ type: 'error', message: error.message });
    }
};
