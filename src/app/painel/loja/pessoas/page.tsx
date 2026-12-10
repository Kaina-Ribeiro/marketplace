// "Pessoas" (the panel prototype, #pessoas-dona): the team and the buyers, with the search on the server.
import { rolesThat } from '@/features/auth/domain/access'
import { PeopleList } from '@/features/auth/components/panel/PeopleList'
import { peopleHref, peopleQueryOf } from '@/features/auth/domain/people'
import { getPeople } from '@/features/auth/server/people'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { MoreLink } from '@/lib/ui/panel/MoreLink'
import { PanelSearch } from '@/lib/ui/panel/PanelSearch'

export const generateMetadata = () => titleFor(rolesThat.manageStore, 'Pessoas')

/** Who has an account, in the list the address asks for. */
export default async function PeoplePage({ searchParams }: PageProps<'/painel/loja/pessoas'>) {
  const address = peopleQueryOf(await searchParams)
  const { people, total } = await getPeople(await getCurrentUser(), address).catch((error) =>
    answerAccessError(error, peopleHref(address)),
  )
  const buyers = people.filter((person) => person.role === 'buyer')
  return (
    <>
      <div className="pn-top">
        <h1 className="pn-h1">Pessoas</h1>
        <PanelSearch
          search={address.search}
          path={peopleHref()}
          label="Buscar pessoa"
          placeholder="Nome ou e-mail"
          maxLength={100}
        />
      </div>
      <PeopleList people={people} />
      <MoreLink
        count={buyers.length}
        href={total > people.length ? peopleHref({ ...address, pages: address.pages + 1 }) : null}
        rows=".pn-ppl .pn-who + select, .pn-ppl .pn-out + button"
      >
        Mostrar mais compradores
      </MoreLink>
      <p className="sr-only" role="status">
        {address.search === '' ? '' : total === 1 ? '1 pessoa' : `${total} pessoas`}
      </p>
      {people.length === 0 ? (
        <p className="pn-none is-plain">
          Ninguém com esse nome ou <span className="pn-nb">e-mail</span>.
        </p>
      ) : null}
    </>
  )
}
