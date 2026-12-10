// The home's frequently asked questions, with the words of Main.dc.html. The artboard's delivery
// answer is a placeholder ("Normalmente em até [PRAZO], das [HORÁRIO]…"); the store's own text,
// `deliveryTimeText(settings)`, answers it instead [proposal, listed in the PR of task 1.5].

/** One question and its answer. */
export type FaqEntry = { question: string; answer: string }

/** The 8 questions of the home, in order; `deliveryTimeText` answers "Quanto tempo…?". */
export function homeFaq(deliveryTimeText: string): FaqEntry[] {
  return [
    {
      question: 'Como eu pago?',
      answer:
        'Só por Pix. Ao finalizar a compra aparece um QR Code e um código copia e cola. O pagamento é aprovado na hora. Por enquanto não aceitamos cartão.',
    },
    {
      question: 'Como recebo meu item?',
      answer:
        'Depois do Pix aprovado, o vendedor envia o item pelo correio do jogo, no nick que você informou. Você acompanha tudo pelo chat do pedido.',
    },
    {
      question: 'Por que meu personagem precisa ser nível 20?',
      answer:
        'O correio do Orbelia só libera a partir do nível 20. Se o personagem estiver abaixo, o item fica guardado e é enviado quando ele chegar no nível 20.',
    },
    { question: 'Quanto tempo demora a entrega?', answer: deliveryTimeText },
    {
      question: 'E se eu digitar o nick errado?',
      answer:
        'Por isso pedimos o nick duas vezes. Se perceber o erro, avise no chat antes da entrega. Item entregue no nick que você informou não pode ser devolvido.',
    },
    {
      question: 'Tem reembolso?',
      answer:
        'Itens consumíveis (pedras, cartas, pérolas, rações, figuras e parecidos) não têm reembolso depois de entregues. Se o item não chegar por erro do vendedor, ele entrega ou devolve o valor.',
    },
    {
      question: 'Vocês me chamam no privado?',
      answer:
        'Nunca. Todo contato acontece no chat do pedido ou nos nossos canais oficiais. Desconfie de quem disser que é da loja fora deles.',
    },
    {
      question: 'A loja tem ligação com o Orbelia?',
      answer: 'Não. Somos uma loja independente, sem ligação com os desenvolvedores do jogo.',
    },
  ]
}
