'use client'
// A page that failed while rendering, inside the site's header and footer (the root layout is not
// wrapped by this boundary). Texts approved by the owner on 2026-12-02; no error detail is shown.
// "Tentar de novo" calls retry(), which fetches and renders the page again (Next.js 16.3+).
import { StatusMessage } from '@/features/shell/components/StatusMessage'

/** The error page. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <StatusMessage
      title="Algo deu errado"
      text="Tente de novo em alguns instantes."
      action={
        <button type="button" className="btn btn-cta btn-lg" onClick={() => retry()}>
          Tentar de novo
        </button>
      }
    />
  )
}
