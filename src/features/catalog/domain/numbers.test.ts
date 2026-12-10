import { describe, expect, it } from 'vitest'
import {
  movementMark,
  ratingAverage,
  reviewsLabel,
  salesLabel,
  soldLabel,
  type Movement,
} from './numbers'

describe('ratingAverage', () => {
  it('always has one decimal, with a comma', () => {
    expect(ratingAverage(4.9)).toBe('4,9')
    expect(ratingAverage(5)).toBe('5,0')
  })
})

describe('labels', () => {
  it('agree with the count', () => {
    expect(reviewsLabel(21)).toBe('21 avaliações')
    expect(reviewsLabel(1)).toBe('1 avaliação')
    expect(soldLabel(41)).toBe('41 vendidos na semana')
    expect(soldLabel(1)).toBe('1 vendido na semana')
    expect(salesLabel(23)).toBe('vendas')
    expect(salesLabel(1)).toBe('venda')
  })
})

describe('movementMark', () => {
  it.each<[Movement, string, string, string]>([
    [{ kind: 'up', places: 3 }, 'up', '▲ 3', 'Subiu 3'],
    [{ kind: 'down', places: 1 }, 'dn', '▼ 1', 'Caiu 1'],
    [{ kind: 'same' }, 'eq', '=', 'Manteve a posição'],
    [{ kind: 'new' }, 'nw', 'Novo', 'Entrou no ranking'],
  ])('%o', (movement, className, text, label) => {
    expect(movementMark(movement)).toEqual({ className, text, label })
  })
})
