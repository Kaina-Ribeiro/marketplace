// Unit tests for the home's FAQ: the 8 questions of the artboards, in order, with the delivery
// answer taken from the store settings instead of the artboard's "[PRAZO]" placeholder.
import { describe, expect, it } from 'vitest'
import { homeFaq } from './faq'

const delivery = 'Entrega em até 30 minutos, das 9h às 23h. Fora desse horário, a partir das 9h.'

describe('homeFaq', () => {
  it('lists the 8 questions of the artboards in order', () => {
    expect(homeFaq(delivery).map((entry) => entry.question)).toEqual([
      'Como eu pago?',
      'Como recebo meu item?',
      'Por que meu personagem precisa ser nível 20?',
      'Quanto tempo demora a entrega?',
      'E se eu digitar o nick errado?',
      'Tem reembolso?',
      'Vocês me chamam no privado?',
      'A loja tem ligação com o Orbelia?',
    ])
  })

  it('answers the delivery time from the settings, never with a placeholder', () => {
    const answers = homeFaq(delivery).map((entry) => entry.answer)
    expect(answers[3]).toBe(delivery)
    expect(answers.join(' ')).not.toMatch(/\[[A-ZÁ-Ú]+\]/u)
  })

  it('keeps the artboard words of the other answers', () => {
    expect(homeFaq(delivery)[0]!.answer).toBe(
      'Só por Pix. Ao finalizar a compra aparece um QR Code e um código copia e cola. O pagamento é aprovado na hora. Por enquanto não aceitamos cartão.',
    )
  })
})
