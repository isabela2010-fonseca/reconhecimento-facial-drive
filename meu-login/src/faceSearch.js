import * as faceapi from 'face-api.js'
import heic2any from 'heic2any'

let modelosCarregados = false

async function normalizarBlobImagem(blob, nomeArquivo = '') {
  const ehHeic =
    /heic|heif/i.test(blob.type) || /\.(heic|heif)$/i.test(nomeArquivo)

  if (!ehHeic) return blob

  const convertido = await heic2any({
    blob,
    toType: 'image/jpeg',
    quality: 0.9,
  })

  return Array.isArray(convertido) ? convertido[0] : convertido
}

export async function carregarModelosFaceApi() {
  if (modelosCarregados) return

  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
    faceapi.nets.faceLandmark68Net.loadFromUri('/models'),
    faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
  ])

  modelosCarregados = true
}

export async function gerarDescritorDeBlob(blob) {
  const img = await faceapi.bufferToImage(blob)
  const deteccao = await faceapi
    .detectSingleFace(img, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor()

  if (!deteccao) return null
  return deteccao.descriptor
}

export async function encontrarFotosComRosto(
  selfieBlob,
  imagensDrive,
  baixarBlobFn,
  limiteDistancia = 0.68,
  onProgresso
) {
  await carregarModelosFaceApi()

  const descritorSelfie = await gerarDescritorDeBlob(selfieBlob)
  console.log('Descritor da selfie:', descritorSelfie ? 'OK' : 'NULL')
  if (!descritorSelfie) {
    throw new Error('Não foi possível detectar um rosto nítido na selfie enviada.')
  }

  const encontradas = []

  for (let i = 0; i < imagensDrive.length; i++) {
    const imgInfo = imagensDrive[i]
    if (onProgresso) {
      onProgresso(i + 1, imagensDrive.length)
    }

    try {
      const blobBruto = await baixarBlobFn(imgInfo.id)
      const blob = await normalizarBlobImagem(blobBruto, imgInfo.name)
      const img = await faceapi.bufferToImage(blob)

      const deteccoes = await faceapi
        .detectAllFaces(img, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptors()

      const distancias = deteccoes.map((d) =>
        Number(faceapi.euclideanDistance(descritorSelfie, d.descriptor).toFixed(3))
      )
      console.log(`Foto ${i + 1} (${imgInfo.name}):`, {
        rostosDetectados: deteccoes.length,
        distancias,
      })

      const deuMatch = distancias.some((dist) => dist <= limiteDistancia)

      if (deuMatch) {
        encontradas.push({
          ...imgInfo,
          previewUrl: URL.createObjectURL(blob),
        })
      }
    } catch (err) {
      console.error(`Erro na foto ${i + 1} (${imgInfo.name}):`, err)
      continue
    }
  }

  return encontradas
}