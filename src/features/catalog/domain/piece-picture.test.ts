import { expect, test } from 'vitest'
import { pieceWell } from './piece-picture'

const own = { thumb: '/own/thumb', full: '/own/full' }
const kit = { thumb: '/kit/thumb', full: '/kit/full' }

test('a piece with a picture shows it whole', () => {
  expect(pieceWell('hat', own, kit)).toMatchObject({
    backgroundImage: 'url(/own/thumb)',
    backgroundSize: 'cover',
  })
})

test('a piece without one shows its cut of the picture of the kit', () => {
  expect(pieceWell('hat', null, kit)).toMatchObject({
    backgroundImage: 'url(/kit/full)',
    backgroundSize: '320%',
    backgroundPosition: '33% 8%',
  })
})

test('the well stays empty without a picture, or for a piece that left the kit', () => {
  expect(pieceWell('outfit', null, null)).toEqual({})
  expect(pieceWell(null, null, kit)).toEqual({})
})
