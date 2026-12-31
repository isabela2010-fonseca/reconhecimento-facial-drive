# Face React — Reconhecimento Facial com Google Drive

Aplicacao full-stack para gerenciamento de eventos e acesso a fotos armazenadas no Google Drive por meio de reconhecimento facial. Administradores autenticam-se com conta Google para criar e gerenciar eventos vinculados a pastas do Drive, enquanto convidados acessam os eventos pelo link gerado.

---

## Objetivo

A partir de uma conta de administrador cadastrada e de uma pasta do Google Drive, o sistema permite:

1. autenticar o administrador via Google OAuth 2.0;
2. criar, editar, listar e excluir eventos com data de validade opcional;
3. gerar um link de acesso para convidados (`/?evento=<slug_link>`);
4. buscar metadados e entregar fotos do evento a partir do Google Drive.

---

## Arquitetura e Modelo

O projeto e dividido em duas partes principais no repositorio `reconhecimento-facial-drive`:

* **Back-end (`backend/`):** API REST em FastAPI com autenticacao via token do Google (`google-auth`), persistencia com SQLAlchemy (`Admin` e `Evento`) e consulta de arquivos na Google Drive API v3.
* **Front-end (`meu-login/`):** aplicacao web em React + Vite com login Google para a area do administrador e acesso por link de evento.

### URLs em producao (Render)

* **Front-end (Static Site):** `https://reconhecimento-facial-drive-4qp2.onrender.com`
* **Back-end (Web Service):** `https://reconhecimento-facial-drive.onrender.com`
* **Documentacao da API (Swagger):** `https://reconhecimento-facial-drive.onrender.com/docs`

---

## Endpoints Principais

| Metodo | Rota | Descricao | Autenticacao |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/google` | Valida o token Google do administrador e retorna seus eventos | Nao (`credential` no corpo) |
| `POST` | `/eventos` | Cria um evento vinculado a uma pasta do Drive e gera o link do convidado | Bearer Token (Google) |
| `GET` | `/eventos/{slug_link}` | Consulta os dados publicos de um evento e verifica validade | Nao |
| `GET` | `/eventos/{slug_link}/foto/{file_id}` | Busca metadados e baixa/retorna a imagem via Google Drive API | Nao |
| `PUT` | `/eventos/{evento_id}` | Atualiza titulo, link da pasta do Drive e data de validade | Bearer Token (Google) |
| `DELETE` | `/eventos/{evento_id}` | Remove um evento do administrador | Bearer Token (Google) |

---

## Variaveis de Ambiente

### Back-end (`backend/.env` ou Environment no Render)

```text
GOOGLE_CLIENT_ID=...
GOOGLE_DRIVE_API_KEY=...
FRONTEND_URL=[https://reconhecimento-facial-drive-4qp2.onrender.com](https://reconhecimento-facial-drive-4qp2.onrender.com)
Front-end (meu-login/.env ou Environment no Render)PlaintextVITE_API_URL=[https://reconhecimento-facial-drive.onrender.com](https://reconhecimento-facial-drive.onrender.com)
Como ExecutarExecutar o back-end localmenteNo diretorio backend/:Bashuvicorn app.main:app --reload
A API fica disponivel em http://localhost:8000 e a documentacao interativa em http://localhost:8000/docs.Executar o front-end localmenteNo diretorio meu-login/:Bashnpm install
npm run dev
A interface fica disponivel em http://localhost:5173.Configuracao no Render e Google CloudRender — Back-end (Web Service): configurado com uvicorn no comando de inicializacao e CORSMiddleware liberando a origem do front-end.Render — Front-end (Static Site): diretorio raiz meu-login, comando de build npm install && npm run build, diretorio de publicacao dist e variavel VITE_API_URL apontando para o back-end.Google Cloud Console: URL do front-end cadastrada em Origens JavaScript autorizadas no Cliente Web 1 (OAuth 2.0) para evitar erro origin_mismatch.Organizacao do Projeto.
├── backend/
│   └── app/
│       ├── main.py                 # Rotas da API, CORS, autenticacao e Drive
│       ├── database.py             # Inicializacao e sessao do banco
│       └── models.py               # Modelos Admin e Evento
└── meu-login/
    ├── src/                        # Componentes e paginas React
    └── package.json                # Dependencias e scripts do front-end
Funcionamento ResumidoPara cada operacao principal:o administrador faz login com o Google no front-end e envia a credencial para /auth/google;o back-end valida o token com o GOOGLE_CLIENT_ID e verifica se o e-mail esta cadastrado como Admin;na criacao de eventos, o back-end gera um slug_link e monta o link_convidado com base na URL do front-end;no acesso a fotos, o back-end valida o evento e sua data de validade, extrai o ID da pasta do Drive e consulta a Google Drive API v3.Limites da Implementacao AtualNo plano gratuito do Render, a instancia do back-end pode hibernar apos inatividade e levar alguns segundos para responder na primeira requisicao.A validacao de parents da pasta do Drive em /eventos/{slug_link}/foto/{file_id} esta comentada no main.py atual.
