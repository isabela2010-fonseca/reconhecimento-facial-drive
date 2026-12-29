export function extrairFolderId(driveUrl) {
  if (!driveUrl) return null

  const matchFolder = driveUrl.match(/\/folders\/([a-zA-Z0-9_-]+)/)
  if (matchFolder) return matchFolder[1]

  const matchId = driveUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/)
  if (matchId) return matchId[1]

  return null
}

export async function listarImagensPastaDrive({ folderId, accessToken, apiKey }) {
  const imagens = []
  let pageToken = null

  const query = `'${folderId}' in parents and trashed = false and mimeType contains 'image/' and mimeType != 'application/vnd.google-apps.folder'`

  do {
    const params = new URLSearchParams({
      q: query,
      fields: 'nextPageToken, files(id, name, mimeType, webViewLink, thumbnailLink)',
      pageSize: '100',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    })

    if (pageToken) {
      params.set('pageToken', pageToken)
    }
    if (apiKey && !accessToken) {
      params.set('key', apiKey)
    }

    const headers = {}
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`
    }

    const url = `https://www.googleapis.com/drive/v3/files?${params.toString()}`
    const res = await fetch(url, { headers })
    const data = await res.json()

    if (!res.ok) {
      throw new Error(data.error?.message || 'Erro ao listar arquivos no Google Drive.')
    }

    if (Array.isArray(data.files)) {
      imagens.push(...data.files)
    }

    pageToken = data.nextPageToken || null
  } while (pageToken)

  return imagens
}

export async function baixarImagemBlobDrive({
  fileId,
  accessToken,
  apiKey,
  apiUrl,
  slugEvento,
}) {
  if (apiUrl && slugEvento) {
    const backendUrl = `${apiUrl.replace(/\/+$/, '')}/eventos/${slugEvento}/foto/${fileId}`
    const res = await fetch(backendUrl)

    if (!res.ok) {
      throw new Error(`Falha ao baixar imagem (${fileId}) pelo servidor.`)
    }

    return await res.blob()
  }

  const params = new URLSearchParams({
    alt: 'media',
    supportsAllDrives: 'true',
  })

  if (apiKey && !accessToken) {
    params.set('key', apiKey)
  }

  const headers = {}
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?${params.toString()}`
  const res = await fetch(url, { headers })

  if (!res.ok) {
    throw new Error(`Falha ao baixar imagem (${fileId}).`)
  }

  return await res.blob()
}