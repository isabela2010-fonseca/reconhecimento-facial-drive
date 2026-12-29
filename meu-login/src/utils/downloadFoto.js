export async function baixarFotoNoSite(foto) {
  const nomeBase = foto.name || `foto-${foto.id || 'imagem'}.jpg`
  const url = foto.previewUrl

  if (!url) return

  const resposta = await fetch(url)
  const blob = await resposta.blob()
  const blobUrl = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = blobUrl
  link.download = nomeBase
  document.body.appendChild(link)
  link.click()
  link.remove()

  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
}