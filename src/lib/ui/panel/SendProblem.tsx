import { WarningIcon } from '../icons'

/** Why the button above or beside it did nothing (`problem` of useSend). */
export function SendProblem({ problem }: { problem: string | null }) {
  return problem ? (
    <p className="pn-err" role="alert">
      <WarningIcon />
      <span>{problem}</span>
    </p>
  ) : null
}
