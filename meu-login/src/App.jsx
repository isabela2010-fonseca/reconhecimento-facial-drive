import { useEffect, useState } from 'react'
import { GoogleLogin, googleLogout } from '@react-oauth/google'
import {
  extrairFolderId,
  listarImagensPastaDrive,
  baixarImagemBlobDrive,
} from './googleDrive'
import { encontrarFotosComRosto } from './faceSearch'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
const DRIVE_API_KEY = import.meta.env.VITE_GOOGLE_DRIVE_API_KEY

function App() {
  const params = new URLSearchParams(window.location.search)
  const slugEvento = params.get('evento')

  // Estados do Admin
  const [token, setToken] = useState(null)
  const [admin, setAdmin] = useState(null)
  const [eventos, setEventos] = useState([])
  const [erroAuth, setErroAuth] = useState('')
  const [imgError, setImgError] = useState(false)

  // Estados do formulário de novo evento e edição
  const [titulo, setTitulo] = useState('')
  const [driveUrl, setDriveUrl] = useState('')
  const [dataValidade, setDataValidade] = useState('')
  const [eventoEditando, setEventoEditando] = useState(null)
  const [criando, setCriando] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [linkCopiado, setLinkCopiado] = useState('')

  // Estados do Convidado (quando acessa ?evento=...)
  const [eventoPublico, setEventoPublico] = useState(null)
  const [carregandoEvento, setCarregandoEvento] = useState(Boolean(slugEvento))
  const [erroEvento, setErroEvento] = useState('')
  const [selfie, setSelfie] = useState(null)
  const [buscando, setBuscando] = useState(false)
  const [progressoBusca, setProgressoBusca] = useState('')
  const [fotosEncontradas, setFotosEncontradas] = useState(null)
  const [totalAnalisadas, setTotalAnalisadas] = useState(0)
  const [erroBusca, setErroBusca] = useState('')
  const [fotoAberta, setFotoAberta] = useState(null)

  useEffect(() => {
    if (!slugEvento) return

    const carregarEvento = async () => {
      try {
        const res = await fetch(`${API_URL}/eventos/${slugEvento}`)
        const data = await res.json()
        if (!res.ok) {
          setErroEvento(data.detail || 'Evento não encontrado.')
        } else {
          setEventoPublico(data)
        }
      } catch {
        setErroEvento('Não foi possível conectar ao servidor.')
      } finally {
        setCarregandoEvento(false)
      }
    }

    carregarEvento()
  }, [slugEvento])

  useEffect(() => {
    if (!fotoAberta) return
    const aoApertarTecla = (e) => {
      if (e.key === 'Escape') setFotoAberta(null)
    }
    window.addEventListener('keydown', aoApertarTecla)
    return () => window.removeEventListener('keydown', aoApertarTecla)
  }, [fotoAberta])

  const handleSuccess = async (credentialResponse) => {
    setErroAuth('')
    setMensagem('')
    const credential = credentialResponse.credential

    try {
      const res = await fetch(`${API_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      })

      const data = await res.json()

      if (!res.ok) {
        setErroAuth(data.detail || 'Acesso negado.')
        return
      }

      setToken(credential)
      setAdmin(data.admin)
      setEventos(data.eventos || [])
      setImgError(false)
    } catch {
      setErroAuth('Erro ao conectar com o back-end (confira se o Uvicorn está rodando).')
    }
  }

  const handleLogout = () => {
    googleLogout()
    setToken(null)
    setAdmin(null)
    setEventos([])
    setErroAuth('')
    setMensagem('')
    setImgError(false)
    setEventoEditando(null)
  }

  const handleCriarEvento = async (e) => {
    e.preventDefault()
    setMensagem('')
    setErroAuth('')

    if (!titulo.trim() || !driveUrl.trim()) {
      setMensagem('Preencha o título e o link da pasta do Google Drive.')
      return
    }

    setCriando(true)
    try {
      const res = await fetch(`${API_URL}/eventos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          titulo: titulo.trim(),
          drive_folder_url: driveUrl.trim(),
          data_validade: dataValidade || null,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setMensagem(data.detail || 'Erro ao criar evento.')
        return
      }

      setEventos((prev) => [data, ...prev])
      setTitulo('')
      setDriveUrl('')
      setDataValidade('')
      setMensagem('Evento criado com sucesso!')
    } catch {
      setMensagem('Falha ao conectar com o servidor ao criar o evento.')
    } finally {
      setCriando(false)
    }
  }

  const handleSalvarEdicao = async (e) => {
    e.preventDefault()
    try {
      const res = await fetch(`${API_URL}/eventos/${eventoEditando.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          titulo: eventoEditando.titulo.trim(),
          drive_folder_url: eventoEditando.drive_folder_url.trim(),
          data_validade: eventoEditando.data_validade || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        alert(data.detail || 'Erro ao atualizar evento.')
        return
      }
      setEventos((prev) => prev.map((ev) => (ev.id === data.id ? data : ev)))
      setEventoEditando(null)
    } catch {
      alert('Erro ao conectar com o servidor.')
    }
  }

  const handleExcluirEvento = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir este evento?')) return
    try {
      const res = await fetch(`${API_URL}/eventos/${id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      const data = await res.json()
      if (!res.ok) {
        alert(data.detail || 'Erro ao excluir evento.')
        return
      }
      setEventos((prev) => prev.filter((ev) => ev.id !== id))
    } catch {
      alert('Erro ao conectar com o servidor.')
    }
  }

  const copiarLink = async (slug) => {
    const url = `${window.location.origin}/?evento=${slug}`
    try {
      await navigator.clipboard.writeText(url)
      setLinkCopiado(slug)
      setTimeout(() => setLinkCopiado(''), 2000)
    } catch {
      prompt('Copie o link abaixo:', url)
    }
  }

  const handleBuscarRosto = async (e) => {
    e.preventDefault()
    setErroBusca('')
    setFotosEncontradas(null)
    setFotoAberta(null)
    setProgressoBusca('')

    if (!selfie) {
      setErroBusca('Selecione uma selfie primeiro.')
      return
    }

    if (!DRIVE_API_KEY) {
      setErroBusca('API Key do Google Drive não configurada (VITE_GOOGLE_DRIVE_API_KEY).')
      return
    }

    const folderId = extrairFolderId(eventoPublico?.drive_folder_url)
    if (!folderId) {
      setErroBusca('Não foi possível identificar o ID da pasta do Google Drive deste evento.')
      return
    }

    setBuscando(true)
    try {
      setProgressoBusca('Listando fotos da pasta no Google Drive...')
      const imagens = await listarImagensPastaDrive({
        folderId,
        apiKey: DRIVE_API_KEY,
      })

      if (imagens.length === 0) {
        setErroBusca('Nenhuma imagem encontrada na pasta (verifique se ela está pública).')
        return
      }

      setTotalAnalisadas(imagens.length)
      const resultados = await encontrarFotosComRosto(
        selfie,
        imagens,
        (fileId) =>
          baixarImagemBlobDrive({
            fileId,
            apiKey: DRIVE_API_KEY,
            apiUrl: API_URL,
            slugEvento,
          }),
        0.80,
        (atual, total) => setProgressoBusca(`Analisando foto ${atual} de ${total}...`)
      )

      setFotosEncontradas(resultados)
    } catch (err) {
      setErroBusca(err.message || 'Erro ao buscar fotos no Google Drive.')
    } finally {
      setBuscando(false)
      setProgressoBusca('')
    }
  }

  // --- MODO CONVIDADO (quando há ?evento=... na URL) ---
  if (slugEvento) {
    return (
      <div className="page">
        <div className="card card-evento">
          {carregandoEvento ? (
            <p className="texto-vazio">Carregando evento...</p>
          ) : erroEvento ? (
            <>
              <h2 className="titulo-principal" style={{ color: '#e53935' }}>Ops!</h2>
              <p className="texto-vazio">{erroEvento}</p>
              <a href="/" className="link-voltar">
                Voltar para a página inicial
              </a>
            </>
          ) : (
            <>
              <span className="badge">Evento</span>
              <h2 className="evento-publico-titulo">{eventoPublico.titulo}</h2>
              <p className="evento-publico-org">
                Organizado por {eventoPublico.organizador}
              </p>

              <form onSubmit={handleBuscarRosto} className="placeholder-upload">
                <p className="upload-titulo">
                  Envie uma selfie para encontrar suas fotos
                </p>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setSelfie(e.target.files?.[0] || null)}
                  className="input-file"
                />
                <button
                  type="submit"
                  disabled={buscando}
                  className="btn-criar btn-full"
                >
                  {buscando ? progressoBusca || 'Analisando fotos...' : 'Buscar minhas fotos'}
                </button>
                {erroBusca && <p className="erro-inline">{erroBusca}</p>}
              </form>

              {fotosEncontradas && (
                <div className="resultados-wrapper">
                  <p className="resultados-titulo">
                    {fotosEncontradas.length} foto(s) encontrada(s) (de {totalAnalisadas} analisadas)
                  </p>
                  {fotosEncontradas.length === 0 ? (
                    <p className="texto-vazio">Nenhuma foto com o seu rosto foi encontrada.</p>
                  ) : (
                    <div className="grade-fotos">
                      {fotosEncontradas.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className="card-foto"
                          onClick={() => setFotoAberta(f)}
                        >
                          <img
                            src={f.previewUrl}
                            alt={f.name}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {fotoAberta && (
                <div
                  className="modal-fundo"
                  onClick={() => setFotoAberta(null)}
                >
                  <div
                    className="modal-caixa"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="modal-fechar"
                      onClick={() => setFotoAberta(null)}
                      aria-label="Fechar foto"
                    >
                      ×
                    </button>
                    <img
                      src={fotoAberta.previewUrl}
                      alt={fotoAberta.name}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    )
  }

  // --- MODO ADMIN (Login e Painel Pós-Login) ---
  return (
    <div className="page">
      <div className={admin ? 'card card-admin' : 'card'}>
        {!admin ? (
          <>
            <h2 className="titulo-principal">Área do Administrador</h2>
            <p className="subtitulo">
              Faça login com uma conta Google cadastrada para gerenciar eventos.
            </p>
            <div className="login-wrapper">
              <GoogleLogin
                onSuccess={handleSuccess}
                onError={() => setErroAuth('Falha no login com o Google.')}
              />
            </div>
            {erroAuth && <p className="erro">{erroAuth}</p>}
          </>
        ) : (
          <div>
            <div className="admin-header">
              <div className="admin-info">
                {admin.foto_url && !imgError ? (
                  <img
                    src={admin.foto_url}
                    alt={admin.nome}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="avatar"
                  />
                ) : (
                  <div className="avatar-fallback">
                    {admin.nome?.[0]?.toUpperCase() || 'A'}
                  </div>
                )}
                <div>
                  <h3 className="admin-nome">{admin.nome}</h3>
                  <p className="admin-email">{admin.email}</p>
                </div>
              </div>
              <button onClick={handleLogout} className="btn-sair">
                Sair
              </button>
            </div>

            <hr className="divisor" />

            <h3 className="secao-titulo">Criar novo evento / projeto</h3>
            <form onSubmit={handleCriarEvento} className="form">
              <div>
                <label className="label">Nome da confraternização / evento</label>
                <input
                  type="text"
                  placeholder="Ex: Churrasco da Turma 2026"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  className="input"
                />
              </div>

              <div>
                <label className="label">Link da pasta do Google Drive</label>
                <input
                  type="url"
                  placeholder="https://drive.google.com/drive/folders/..."
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                  className="input"
                />
                <small className="aviso-pasta">
                  A pasta deve estar pública ("Qualquer pessoa com o link pode ver") para que os convidados consigam encontrar as fotos.
                </small>
              </div>

              <div>
                <label className="label">Data de validade (opcional)</label>
                <input
                  type="date"
                  value={dataValidade}
                  onChange={(e) => setDataValidade(e.target.value)}
                  className="input"
                />
              </div>

              <button type="submit" disabled={criando} className="btn-criar">
                {criando ? 'Salvando...' : 'Criar evento e gerar link'}
              </button>

              {mensagem && <p className="mensagem">{mensagem}</p>}
            </form>

            <hr className="divisor" />

            <h3 className="secao-titulo">Seus eventos ({eventos.length})</h3>

            {eventos.length === 0 ? (
              <p className="texto-vazio">Você ainda não criou nenhum evento.</p>
            ) : (
              <div className="eventos-lista">
                {eventos.map((ev) => (
                  <div key={ev.id} className="evento-card">
                    {eventoEditando?.id === ev.id ? (
                      <form onSubmit={handleSalvarEdicao} className="form-edicao">
                        <input
                          type="text"
                          value={eventoEditando.titulo}
                          onChange={(e) =>
                            setEventoEditando({ ...eventoEditando, titulo: e.target.value })
                          }
                          className="input"
                          required
                        />
                        <input
                          type="url"
                          value={eventoEditando.drive_folder_url}
                          onChange={(e) =>
                            setEventoEditando({
                              ...eventoEditando,
                              drive_folder_url: e.target.value,
                            })
                          }
                          className="input"
                          required
                        />
                        <input
                          type="date"
                          value={eventoEditando.data_validade || ''}
                          onChange={(e) =>
                            setEventoEditando({
                              ...eventoEditando,
                              data_validade: e.target.value,
                            })
                          }
                          className="input"
                        />
                        <div className="evento-acoes">
                          <button type="submit" className="btn-secundario">
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEventoEditando(null)}
                            className="btn-secundario"
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="evento-info">
                          <strong className="evento-titulo">{ev.titulo}</strong>
                          <a
                            href={ev.drive_folder_url}
                            target="_blank"
                            rel="noreferrer"
                            className="evento-drive-link"
                          >
                            Abrir pasta no Drive
                          </a>
                          <div className="evento-meta">
                            Link do convidado: <code>/?evento={ev.slug_link}</code>
                          </div>
                          <div className="evento-meta">
                            {ev.data_validade
                              ? `Válido até: ${ev.data_validade}`
                              : 'Sem data de validade'}
                          </div>
                        </div>
                        <div className="evento-acoes">
                          <button
                            type="button"
                            onClick={() => copiarLink(ev.slug_link)}
                            className="btn-secundario"
                          >
                            {linkCopiado === ev.slug_link ? 'Copiado!' : 'Copiar link'}
                          </button>
                          <a
                            href={`/?evento=${ev.slug_link}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-secundario"
                          >
                            Abrir
                          </a>
                          <button
                            type="button"
                            onClick={() => setEventoEditando({ ...ev })}
                            className="btn-secundario"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExcluirEvento(ev.id)}
                            className="btn-excluir"
                          >
                            Excluir
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default App