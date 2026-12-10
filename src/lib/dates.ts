// Dates on screen. The database keeps UTC; the store lives in São Paulo, also when the server or the
// buyer does not. Every function takes the date, and "now" when it needs one, so the server and the
// browser write the same words.

type DateValue = Date | string

const timeZone = 'America/Sao_Paulo'
const time = new Intl.DateTimeFormat('pt-BR', {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const date = new Intl.DateTimeFormat('pt-BR', {
  timeZone,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** "14:02" */
export function timeText(value: DateValue): string {
  return time.format(new Date(value))
}

/** "12/11/2026" */
export function dateText(value: DateValue): string {
  return date.format(new Date(value))
}

/** Whether both are on the same day. */
export function isSameDay(a: DateValue, b: DateValue): boolean {
  return dateText(a) === dateText(b)
}

const DAY_MS = 86_400_000

/** "Hoje", "Ontem" or the date. */
export function dayText(value: DateValue, now: DateValue): string {
  if (isSameDay(value, now)) return 'Hoje'
  // Every day of São Paulo has 24 hours: Brazil has had no daylight saving time since 2019.
  const yesterday = new Date(new Date(now).getTime() - DAY_MS)
  return isSameDay(value, yesterday) ? 'Ontem' : dateText(value)
}

/** Midnight, when the day of this time began. */
export function dayStart(value: DateValue): Date {
  const [hour, minute] = timeText(value).split(':').map(Number)
  // São Paulo is whole hours behind UTC, so the seconds are the same in both.
  const thisMinute = Math.floor(new Date(value).getTime() / 60_000)
  return new Date((thisMinute - hour! * 60 - minute!) * 60_000)
}

/** The hour of the day, from 0 to 23. */
export function hourOf(value: DateValue): number {
  return Number(timeText(value).slice(0, 2))
}

const agoUnits = [
  { minutes: 365 * 1440, one: 'ano', many: 'anos' },
  { minutes: 30 * 1440, one: 'mês', many: 'meses' },
  { minutes: 7 * 1440, one: 'semana', many: 'semanas' },
  { minutes: 1440, one: 'dia', many: 'dias' },
  { minutes: 60, one: 'hora', many: 'horas' },
  { minutes: 1, one: 'minuto', many: 'minutos' },
] as const

/** "agora", "há 2 dias", "há 1 semana": in whole units, always rounded down. */
export function agoText(value: DateValue, now: DateValue): string {
  const minutes = (new Date(now).getTime() - new Date(value).getTime()) / 60_000
  const unit = agoUnits.find((one) => minutes >= one.minutes)
  if (!unit) return 'agora'
  const count = Math.floor(minutes / unit.minutes)
  return `há ${count} ${count === 1 ? unit.one : unit.many}`
}
