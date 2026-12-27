export const screenshotTypes = ['image/jpeg', 'image/png', 'image/webp']
export const screenshotMaxBytes = 5 * 1024 * 1024

export function imageUploadError(file) {
  if (!file) return ''
  if (!screenshotTypes.includes(file.type)) return 'JPEG・PNG・WebPの画像を選択してください。'
  if (file.size > screenshotMaxBytes) return '画像は5MB以下にしてください。'
  return ''
}

export function screenshotPayload(image, text = '') {
  const payload = new FormData()
  payload.append('image', image)
  if (text.trim()) payload.append('text', text.trim())
  return payload
}
