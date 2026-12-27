import test from 'node:test'
import assert from 'node:assert/strict'
import { File } from 'node:buffer'
import { imageUploadError, screenshotMaxBytes, screenshotPayload } from '../src/screenshot.js'

test('screenshot upload validates file type and size', () => {
  assert.equal(imageUploadError(new File(['png'], 'task.png', { type: 'image/png' })), '')
  assert.ok(imageUploadError(new File(['text'], 'task.txt', { type: 'text/plain' })))
  assert.ok(imageUploadError({ type: 'image/jpeg', size: screenshotMaxBytes + 1 }))
  assert.equal(imageUploadError({ type: 'image/webp', size: screenshotMaxBytes }), '')
})

test('screenshot payload works without text and includes optional trimmed text', () => {
  const image = new File(['png'], 'task.png', { type: 'image/png' })
  const payload = screenshotPayload(image)
  assert.equal(payload.get('image').name, 'task.png')
  assert.equal(payload.has('text'), false)
  assert.equal(screenshotPayload(image, '  補足  ').get('text'), '補足')
})
