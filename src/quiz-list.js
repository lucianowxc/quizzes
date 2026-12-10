async function loadQuizList() {
    try {
        showLoadingIndicator();
        const response = await fetch('quizList.json');
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        window.quizzes = data.quizzes.slice().reverse(); // Store quizzes globally in reverse order
        displayQuizzes();
    } catch (error) {
        console.error('Erro ao carregar a lista de quizzes:', error);
        alert('Erro ao carregar a lista de quizzes. Por favor, tente novamente mais tarde.');
    } finally {
        hideLoadingIndicator();
    }
}

function displayQuizzes() {
    const quizPostsContainer = document.getElementById('quiz-posts');
    quizPostsContainer.innerHTML = ''; // Reset posts

    const filteredQuizzes = filterQuizzes(window.quizzes, currentQuizSearch);
    const totalPages = Math.ceil(filteredQuizzes.length / quizzesPerPage);
    currentPage = Math.min(currentPage, Math.max(totalPages, 1));
    const startIndex = (currentPage - 1) * quizzesPerPage;
    const endIndex = startIndex + quizzesPerPage;
    const quizzesToShow = filteredQuizzes.slice(startIndex, endIndex);

    if (filteredQuizzes.length === 0) {
        const emptyMessage = document.createElement('p');
        emptyMessage.className = 'quiz-search-empty';
        emptyMessage.textContent = 'Nenhum quiz encontrado.';
        quizPostsContainer.appendChild(emptyMessage);
    }

    quizzesToShow.forEach(quiz => {
        const post = document.createElement('div');
        post.className = 'quiz-post';
        post.innerHTML = `
            <h3>${quiz.name}</h3>
            <p>${quiz.description}</p>
            <div>
                <button onclick="loadQuizFromPost('${quiz.file}')">Começar Quiz</button>
                <button class="share-button" onclick="shareQuiz('${quiz.file}')">🔗</button>
            </div>
        `;
        quizPostsContainer.appendChild(post);
    });

    // Add the upload quiz post
    const uploadPost = document.createElement('div');
    uploadPost.className = 'quiz-post';
    uploadPost.innerHTML = `
        <h3>Carregar Quiz do Arquivo</h3>
        <p>Faça upload de um arquivo JSON para carregar um quiz personalizado.</p>
        <input type="file" id="file-input" accept=".json" aria-label="Carregar quiz do arquivo">
        <button onclick="loadUploadedQuiz()">Carregar Quiz do Arquivo</button>
    `;
    quizPostsContainer.appendChild(uploadPost);

    // Add pagination controls
    if (totalPages > 0) {
        const paginationControls = document.createElement('div');
        paginationControls.className = 'pagination-controls';
        paginationControls.innerHTML = `
            <button onclick="prevPage()" ${currentPage === 1 ? 'disabled' : ''}>Anterior</button>
            <span>Página ${currentPage} de ${totalPages}</span>
            <button onclick="nextPage()" ${currentPage >= totalPages ? 'disabled' : ''}>Próxima</button>
        `;
        quizPostsContainer.appendChild(paginationControls);
    }

    updateDarkModeStyles(); // Ensure dark mode styles are applied
}

function prevPage() {
    if (currentPage > 1) {
        currentPage--;
        displayQuizzes();
    }
}

function filterQuizzes(quizzes, search) {
    return quizzes.filter(quiz =>
        `${quiz.name} ${quiz.description}`.toLocaleLowerCase('pt-BR').includes(search)
    );
}

function nextPage() {
    const filteredCount = filterQuizzes(window.quizzes, currentQuizSearch).length;
    if ((currentPage * quizzesPerPage) < filteredCount) {
        currentPage++;
        displayQuizzes();
    }
}

async function loadQuizFromPost(file) {
    try {
        showLoadingIndicator();
        const response = await fetch(file);
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        if (QuizCore.getQuizType(data) === 'axes') QuizCore.validateQuiz(data);
        quizData = data;
        currentQuizFile = file; // Store the current quiz file name
        document.title = quizData.title || 'Quiz'; // Update page title
        window.history.pushState({}, quizData.title, `?quiz=${file}`); // Update URL
        initializeQuiz();
    } catch (error) {
        console.error('Erro ao carregar o quiz selecionado:', error);
        alert(`Erro ao carregar o quiz selecionado: ${error.message}`);
    } finally {
        hideLoadingIndicator();
    }
}

function loadUploadedQuiz() {
    const fileInput = document.getElementById('file-input');
    const file = fileInput.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(event) {
            try {
                quizData = QuizCore.parseQuizJson(event.target.result);
                currentQuizFile = file.name; // Store the current quiz file name
                document.title = quizData.title || 'Quiz'; // Update page title
                window.history.pushState({}, quizData.title, `?quiz=${file.name}`); // Update URL
                initializeQuiz();
            } catch (error) {
                alert(`Não foi possível carregar o quiz: ${error.message}`);
            }
        };
        reader.onerror = () => alert('Não foi possível ler o arquivo selecionado.');
        reader.readAsText(file);
    } else {
        alert('Por favor, selecione um arquivo JSON.');
    }
}

