# Algoritmos de rebalanceamento de quizzes

## Quizzes por eixos

O rebalanceamento busca uma proposta que distribua os caminhos finais de um quiz por eixos de forma mais uniforme entre os resultados, sem alterar perguntas, respostas, textos ou a estrutura do arquivo.

## Objetivo

Para um quiz com `R` resultados e `C` caminhos finais, o ideal é que cada resultado receba aproximadamente `C / R` caminhos.

A busca é feita em duas dimensões:

- posições dos resultados em `descriptions[*].position`;
- contribuições das respostas em `questions[*].answers[*].axes`.

## Inicialização

Para iniciar longe de um mínimo local, o algoritmo transforma todos os caminhos finais em perfis médios nos eixos disponíveis.

Em seguida:

1. escolhe o primeiro perfil como centro inicial;
2. acrescenta iterativamente o perfil mais distante dos centros existentes;
3. agrupa todos os perfis pelos centros;
4. substitui cada centro pela média dos perfis do grupo;
5. repete o agrupamento até a estabilização.

Esse procedimento começa com uma distribuição espacialmente ampla dos resultados no espaço dos eixos.

## Função objetivo

Para uma distribuição `contagens`, o objetivo normalizado usa a distância relativa da distribuição perfeita:

```text
objetivo =
  Σ ((contagem[r] - C/R) / (C/R))²
  + 1.000.000 × quantidade_de_resultados_inalcançáveis
```

A penalidade de cobertura domina a busca. Assim, uma distribuição mais uniforme só é considerada quando todos os resultados continuam alcançáveis.

O algoritmo mantém os pontos da proposta dentro do intervalo `[-1, 1]`. Contribuições positivas e negativas das respostas não são invertidas, e eixos omitidos continuam omitidos.

## Descenso por coordenadas

Depois da inicialização, o algoritmo visita posições e contribuições uma a uma.

Para cada variável:

1. testa ajustes pequenos em torno do valor atual;
2. calcula a distribuição completa após cada candidato;
3. avalia a função objetivo;
4. conserva o melhor candidato.

Isso é repetido em algumas passagens. Cada passagem melhora uma coordenada por vez e evita mudanças simultâneas difíceis de prever.

## Recozimento simulado

O descenso por coordenadas pode ficar preso em mínimos locais. Para escapar deles, o algoritmo usa recozimento simulado com uma sequência pseudoaleatória determinística.

A temperatura começa em um valor moderado e diminui até quase zero. Em cada tentativa:

- escolhe uma variável aleatória;
- altera seu valor em um passo pequeno;
- calcula novamente toda a distribuição;
- aceita o candidato se melhorar o objetivo;
- pode aceitar temporariamente uma proposta pior conforme a temperatura.

Como a sequência usa uma seed fixa, o resultado é reproduzível.

No estado atual, a busca possui um limite máximo de avaliações e não promete encontrar o ótimo global.

## Reescala opcional

Depois do rebalanceamento, `--rescale` pode ampliar cada eixo separadamente.

Para cada eixo, o algoritmo encontra o maior valor absoluto presente nas respostas ou posições dos resultados e divide todos os valores desse eixo por esse máximo. Assim, o eixo passa a usar a faixa disponível sem alterar sinais, ordem relativa ou proporções.

## Segurança da proposta

O JSON da proposta é validado, as posições e contribuições dos eixos permanecem em `[-1, 1]` e nenhum eixo omitido é criado. Na análise exata, uma proposta só é oferecida quando todos os resultados são alcançáveis. A ferramenta é heurística e não altera o arquivo original no modo de prévia.

## Quizzes tradicionais por pontos

A busca começa na pontuação original e ajusta as contribuições de cada resposta para cada resultado. Uma contribuição ausente pode ser adicionada, mas nenhuma varia mais que 0,2 em relação ao valor original, considerado zero quando ausente. Valores positivos ou negativos não têm o sinal invertido; contribuições originalmente nulas ou ausentes não se tornam negativas.

O objetivo combina cobertura e uniformidade. Para `R` resultados e `C` caminhos finais, a penalidade por resultado inalcançável é `R × (R - 1) + 1`, superior ao maior desequilíbrio normalizado possível:

```text
objetivo =
  Σ ((contagem[r] - C/R) / (C/R))²
  + (R × (R - 1) + 1) × quantidade_de_resultados_inalcançáveis
```

Primeiro, o descenso por coordenadas testa ajustes de -0,1, +0,1, -0,2 e +0,2 e aceita melhorias. Ele usa no máximo metade do orçamento de avaliações, reservando o restante para recozimento simulado. A segunda fase altera uma contribuição por vez, com passos aleatórios limitados; pode aceitar estados iguais ou piores para atravessar platôs e escapar de mínimos locais. A temperatura diminui ao longo dessa fase e a seed fixa torna a busca reproduzível.

A melhor distribuição encontrada é guardada separadamente do estado corrente, inclusive durante movimentos temporariamente piores. Se ela não melhorar o quiz original, nada é oferecido; na análise exata, se ainda houver resultados inalcançáveis, a tentativa é exibida sem download. A busca termina ao atingir uma distribuição perfeitamente uniforme ou o limite de até 3.000 avaliações, reduzido para quizzes com muitos caminhos. Ela não garante o ótimo global.

## Tempo e amostragem na página

O rebalanceamento da página roda em segundo plano com limite configurável de 1 a 300 segundos, inicialmente 30. A busca tenta retornar o resultado disponível antes do prazo; se não conseguir concluir uma análise, o processamento é encerrado e nenhum arquivo é oferecido. O tempo efetivo pode variar conforme o dispositivo.

Até 20.000 caminhos finais são enumerados exatamente. Acima desse limite, a página usa uma amostra de 2.000 caminhos finais, escolhidos uniformemente com reposição e seed fixa. Nos quizzes com ramificações, a escolha considera quantos caminhos finais existem após cada alternativa, para não favorecer ramificações mais curtas. A mesma amostra é usada para comparar todas as propostas.

As contagens e porcentagens da amostra são estimativas, não totais exatos. Uma proposta com melhor distribuição na amostra pode ser baixada mesmo que alguns resultados não apareçam nela; isso não comprova cobertura completa nem demonstra que resultados ausentes sejam impossíveis. O formulário de issue identifica propostas amostradas para revisão. A análise de combinações usa a mesma amostragem acima de 20.000 caminhos; a ferramenta de linha de comando mantém o limite exato por padrão.

