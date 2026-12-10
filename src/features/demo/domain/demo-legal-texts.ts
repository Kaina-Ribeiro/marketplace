// The provisional legal texts of the prototype (Termos, Reembolso and Privacidade.dc.html), word for
// word, for local and staging. The store owner writes the final ones. The quote and the
// `Texto provisório` line of each section mark them as examples; what is in [brackets] is still open.
const notice =
  '> **Texto provisório.** O texto final destas páginas ainda vai ser escrito com a Bel. Cada seção mostra o tema e, quando já existe, a frase que o site usa.'

/** The Markdown of a text: the notice, then each section with the tag. */
const provisional = (sections: Record<string, string>): string =>
  [
    notice,
    ...Object.entries(sections).map(
      ([title, text]) => `## ${title}\n\n\`Texto provisório\`\n\n${text}`,
    ),
  ].join('\n\n')

/** The day these texts entered the store [proposal]: the artboards say "[data a confirmar]". */
const updatedAt = new Date('2026-12-03T12:00:00Z')

/** The legal columns of the demo `settings` row; `termsVersion` is in demo-data.ts. */
export const demoLegalTexts = {
  termsText: provisional({
    'Nível do personagem':
      'Os itens só chegam em personagens nível 20 ou mais. O correio do Orbelia só libera a partir do nível 20. No checkout, a caixa “Estou ciente que meu personagem é LV 20” confirma isso.',
    'Conta e acesso':
      'Você entra com Discord ou Google. Um clique, sem criar senha. Nunca pedimos senha do jogo.',
    Pagamento:
      'Só por Pix. Ao finalizar a compra aparece um QR Code e um código copia e cola. O pagamento é aprovado na hora. Por enquanto não aceitamos cartão.',
    'Entrega no correio do jogo':
      'Depois do Pix aprovado, o vendedor envia o item pelo correio do jogo, no nick que você informou. Você acompanha tudo pelo chat do pedido. Prazo: [a confirmar].',
    'Nick do personagem':
      'Por isso pedimos o nick duas vezes. Se perceber o erro, avise no chat antes da entrega. Item entregue no nick que você informou não pode ser devolvido.',
    'Problemas com o pedido': 'Avise em até 24 h, pelo chat do pedido.',
    Reembolso:
      'Itens consumíveis não têm reembolso depois de entregues. As regras completas estão na [Política de reembolso](/reembolso).',
    Segurança:
      'Nunca chamamos você no privado primeiro. Todo contato acontece no chat do pedido ou nos nossos canais oficiais. Desconfie de quem disser que é da loja fora deles.',
    'Ligação com o Orbelia':
      'Somos uma loja independente, sem ligação com os desenvolvedores do jogo.',
    'Mudanças nestes termos':
      'Aqui entra como a loja avisa quando estes termos mudarem. [a confirmar com a Bel]',
  }),
  termsUpdatedAt: updatedAt,
  refundText: provisional({
    'Itens consumíveis':
      'Itens consumíveis (pedras, cartas, pérolas, rações, figuras e parecidos) não têm reembolso depois de entregues.',
    'Item que não chegou':
      'Se o item não chegar por erro do vendedor, ele entrega ou devolve o valor.',
    'Prazo para avisar': 'Avise em até 24 h. Se algo der errado, avise pelo chat do pedido.',
    'Nick digitado errado':
      'Se perceber o erro, avise no chat antes da entrega. Item entregue no nick que você informou não pode ser devolvido.',
    'Pix não pago':
      'Se o prazo para pagar acabar, nenhum valor é cobrado. Você pode gerar um novo Pix. Prazo do Pix: [a confirmar].',
    'Como o valor volta':
      'Aqui entra como e em quanto tempo o valor volta para você. [a confirmar com a Bel]',
  }),
  refundVersion: 1,
  refundUpdatedAt: updatedAt,
  privacyText: provisional({
    'Dados que guardamos':
      'Na compra, só o nick do personagem. Pedidos salvos: histórico e chat guardados. A lista completa (por exemplo, o que vem da conta do Discord ou do Google) [a confirmar com a Bel].',
    Senha: 'Nunca pedimos senha. Só o nick do personagem.',
    'Para que usamos': 'Aqui entra para que a loja usa cada dado. [a confirmar com a Bel]',
    'Com quem compartilhamos':
      'Aqui entra com quem a loja divide os dados, se dividir. [a confirmar com a Bel]',
    'Por quanto tempo guardamos':
      'Aqui entra por quanto tempo os pedidos e o chat ficam guardados. [a confirmar com a Bel]',
    'Seus direitos':
      'Aqui entram os seus direitos sobre os seus dados (LGPD) e como pedir. [a confirmar com a Bel]',
    Contato: 'Fale com a loja pelo [e-mail de contato] ou pelo WhatsApp e Discord da loja.',
  }),
  privacyVersion: 1,
  privacyUpdatedAt: updatedAt,
} as const
