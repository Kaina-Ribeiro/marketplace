'use client'
// "Pessoas" (the panel prototype, #pessoas-dona): the team as parchment badges, the buyers in a light list. A role
// changes at once, with "Desfazer"; an account is deactivated only after the question.
import { useEffect, useRef, useState } from 'react'
import { PanelDialog } from '@/lib/ui/panel/PanelDialog'
import { SendProblem } from '@/lib/ui/panel/SendProblem'
import { useToast } from '@/lib/ui/panel/Toast'
import { OFFLINE, useSend } from '@/lib/ui/panel/use-send'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import { initialOf, type Role } from '../../domain/account'
import { contactText, ROLE_LABELS, type PersonLine } from '../../domain/people'
import { updateDeactivated, updateRole } from '../../server/people-actions'

const labelOf = (role: Role) => ROLE_LABELS.find((one) => one.role === role)!.label

/** What each one of the team does. */
const teamText = {
  owner: 'Vê e muda tudo na loja.',
  seller: 'Cuida dos itens e envia os pedidos.',
}

type RowProps = {
  person: PersonLine
  /** The role was changed: the person goes to the other list. */
  onRole: (person: PersonLine, before: Role, after: Role) => void
  onDeactivate: (person: PersonLine) => void
}

/** The people of one answer of the server, the team first. */
export function PeopleList({ people }: { people: PersonLine[] }) {
  const toast = useToast()
  const { send } = useSend()
  const [asked, setAsked] = useState<PersonLine | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useTypedEarly(box)
  const moved = useRef<string | null>(null)

  // Who changed lists is drawn again in the other one, and the focus goes along: it was on the role, which is
  // gone, or on "Desfazer", which is on its way out.
  useEffect(() => {
    const left = document.activeElement?.matches('body, .pn-toast button')
    if (moved.current && left) {
      const row = box.current!.querySelector(`[data-person='${CSS.escape(moved.current)}']`)
      row?.querySelector('select')?.focus({ preventScroll: true })
    }
    moved.current = null
  }, [people])

  const row = {
    onRole(person: PersonLine, before: Role, after: Role) {
      moved.current = person.id
      toast({
        text: `${person.name} agora é ${labelOf(after)}.`,
        undo: () => {
          moved.current = person.id
          // The message that had the button is the one place she is looking at.
          send(
            () => updateRole(person.id, before),
            (answer) => {
              if ('error' in answer) toast({ text: answer.error })
            },
            () => toast({ text: OFFLINE }),
          )
        },
      })
    },
    onDeactivate: setAsked,
  }
  const team = people.filter((person) => person.role !== 'buyer')
  const buyers = people.filter((person) => person.role === 'buyer')
  return (
    <div ref={box}>
      {team.length > 0 ? (
        <section>
          <h2 className="pn-h2">Equipe da loja</h2>
          <ul className="pn-team">
            {team.map((person) => (
              <Badge key={person.id} person={person} {...row} />
            ))}
          </ul>
        </section>
      ) : null}
      {buyers.length > 0 ? (
        <section>
          <h2 className="pn-h2">Compradores</h2>
          <div className="fl-card pn-ppl">
            <ul>
              {buyers.map((person) => (
                <Buyer key={person.id} person={person} {...row} />
              ))}
            </ul>
          </div>
        </section>
      ) : null}
      {asked ? <DeactivateDialog person={asked} onClose={() => setAsked(null)} /> : null}
    </div>
  )
}

function Face({ person }: { person: PersonLine }) {
  const isDiscord = person.source === 'Conta do Discord'
  return (
    <span className={isDiscord ? 'pn-av is-dc' : 'pn-av'} aria-hidden="true">
      {initialOf(person.name)}
    </span>
  )
}

function Badge(props: RowProps) {
  const { person } = props
  return (
    <li data-person={person.id} className={person.deactivated ? 'is-off' : undefined}>
      <Face person={person} />
      <strong>
        {person.name}
        {person.isYou ? ' (você)' : ''}
      </strong>
      <span className="x">{contactText(person)}</span>
      {person.role === 'buyer' ? null : <p>{teamText[person.role]}</p>}
      <div className="pn-badge-ft">
        <Controls {...props} />
      </div>
    </li>
  )
}

function Buyer(props: RowProps) {
  const { person } = props
  return (
    <li data-person={person.id} className={person.deactivated ? 'is-off' : undefined}>
      <Face person={person} />
      <span className="pn-who">
        <strong>{person.name}</strong> <span className="x">{contactText(person)}</span>
      </span>
      <Controls {...props} />
    </li>
  )
}

/** The role and the account. The own ones are changed only by another owner. */
function Controls({ person, onRole, onDeactivate }: RowProps) {
  const toast = useToast()
  const { pending, problem, send } = useSend()
  const [chosen, setChosen] = useState<Role | null>(null)
  const { id, name, role, deactivated } = person
  if (person.isYou) return <span className="pn-role">{labelOf(role)}</span>

  function choose(next: Role) {
    if (pending) return
    setChosen(next)
    send(
      () => updateRole(id, next),
      (answer) => {
        if ('error' in answer) toast({ text: answer.error })
        else onRole(person, answer.before, answer.after)
      },
    )
  }
  function reactivate() {
    send(
      () => updateDeactivated(id, false),
      (answer) => toast({ text: 'error' in answer ? answer.error : `Conta de ${name} reativada.` }),
    )
  }
  return (
    <>
      {deactivated ? (
        <span className="pn-out">Conta desativada</span>
      ) : (
        <select
          className="pn-in is-quiet"
          aria-label={`Papel de ${name}`}
          value={(pending ? chosen : null) ?? role}
          onChange={(event) => choose(event.target.value as Role)}
        >
          {ROLE_LABELS.map((one) => (
            <option key={one.role} value={one.role}>
              {one.label}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        className={deactivated ? 'pn-txt' : 'pn-txt is-soft'}
        aria-label={`${deactivated ? 'Reativar' : 'Desativar'} a conta de ${name}`}
        aria-disabled={pending}
        onClick={() => (deactivated ? reactivate() : onDeactivate(person))}
      >
        {deactivated ? 'Reativar' : 'Desativar'}
      </button>
      <SendProblem problem={problem} />
    </>
  )
}

/** The focus starts on "Cancelar": an Enter by accident deactivates nobody. */
function DeactivateDialog({ person, onClose }: { person: PersonLine; onClose: () => void }) {
  const toast = useToast()
  const { pending, problem, send } = useSend()
  const { id, name } = person
  return (
    <PanelDialog title={`Desativar a conta de ${name}?`} onClose={onClose}>
      <p>
        A pessoa sai da loja e não consegue entrar de novo. Os pedidos e as conversas continuam
        guardados.
      </p>
      <SendProblem problem={problem} />
      <div className="pn-acts">
        <button
          type="button"
          className="pn-bad"
          aria-disabled={pending}
          onClick={() =>
            send(
              () => updateDeactivated(id, true),
              (answer) => {
                onClose()
                toast({ text: 'error' in answer ? answer.error : `Conta de ${name} desativada.` })
              },
            )
          }
        >
          Desativar a conta
        </button>
        <button type="button" className="pn-btn2" data-first="" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </PanelDialog>
  )
}
