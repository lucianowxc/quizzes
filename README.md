# Quizzes

- Geração automatizada de quizzes de personalidade a partir do copilot

- Projeto pessoal, para diversão e exploração das possibilidades de engenharia de prompt com o copilot. Código-fonte do site e todos os quizzes foram gerados a partir de prompts no Microsoft Copilot e no GitHub Copilot.

- [Roteiro para criação de quiz](prompts.md)

- [Acesse aqui os quizzes!](https://lucianowxc.github.io/quizzes/)

## Organização do código

- `index.html` e `decision-tree.html` ficam na raiz para preservar os endereços do site; JavaScript e CSS ficam em `src/`.
- `src/quiz-core.js` seleciona a classe de quiz por meio de `QuizCore.createQuiz(data)`. `src/quiz-points.js` e `src/quiz-axes.js` implementam `validate()` e `calculate(respostas, indicesOpcionais)`; o resultado contém `type`, um `ranking` ordenado e `scores` para pontos ou `profile` para eixos.
- A navegação, o progresso e o histórico de respostas são compartilhados por ambas as interfaces em `src/quiz-core.js`. Na análise por pontos, `calculateForAnalysis()` preserva a ordem das chaves encontradas e o desempate próprio das estatísticas.
- `src/quiz-loader.js` compartilha o carregamento do catálogo e dos quizzes entre as duas páginas.
- A validação é explícita: chame `validate()` após criar a instância quando necessário. Em quizzes por eixos, `calculate()` exige contribuição para cada eixo; `calculatePartial()` usa zero para eixos sem resposta e informa as contagens em `counts`.
- `src/quiz-app.js` inicializa a interface principal; `src/quiz-list.js`, `src/quiz-game.js`, `src/quiz-result.js`, `src/quiz-settings.js` e `src/quiz-sharing.js` organizam suas funcionalidades.
- `src/quiz-result.js` mantém a apresentação compartilhada e delega detalhes específicos aos apresentadores de cada formato.
- `src/decision-tree.js` controla a interface de análise. As duas páginas carregam os arquivos dos formatos antes de `src/quiz-core.js` e dos scripts de interface; a interface principal carrega `src/quiz-app.js` por último.
- Ferramentas de desenvolvimento ficam em `tools/`; testes ficam em `src/tests/`.
- Para executar os testes: `node --test src/tests/test-quiz-*.js`.

## Quizzes por eixos

Além dos quizzes de pontuação, o site aceita quizzes com `"type": "axes"`. Veja o exemplo completo em [`quizzes/quizEstiloAventura.json`](quizzes/quizEstiloAventura.json) e as regras de criação em [`prompts.md`](prompts.md#quizzes-por-eixos).

A interface principal apresenta o perfil e o resultado mais próximo. Na página de estatísticas, o quiz interativo mostra o perfil parcial, a variação da última resposta e o resultado mais próximo; eixos sem resposta são tratados como zero. A análise de combinações, o rebalanceamento e a verificação de cobertura do validador ainda não oferecem suporte a esse formato.

Feito por: Luciano Cejnog
Dezembro/2024
