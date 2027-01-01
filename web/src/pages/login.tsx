import { ArrowLeft } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useMe, useSendCode, useVerifyCode } from '@/lib/api'
import { nextPath } from '@/ui/gate'
import { Loading, Primary, Round } from '@/ui/kit'
import { Logo } from '@/ui/logo'

const INPUT =
  'h-15 w-full rounded-full border-0 bg-hero-2 px-6 text-xl font-bold text-white outline-none placeholder:text-white/75 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-sun'

/** Connexion sans mot de passe : un email, un code à six chiffres. */
export function LoginPage() {
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const me = useMe()
  const send = useSendCode()
  const verify = useVerifyCode()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const next = nextPath(search)
  const sent = send.isSuccess

  if (me.isPending) return <Loading />
  if (me.data && !verify.isSuccess) return <Navigate to={next} replace />

  const check = (value: string) =>
    verify.mutate(
      { email, code: value },
      {
        onSuccess: (user) =>
          navigate(user.name ? next : `/bienvenue?suite=${encodeURIComponent(next)}`, { replace: true }),
        onError: () => setCode(''),
      },
    )
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (sent) check(code)
    else send.mutate(email)
  }
  const error = sent ? verify.error : send.error

  return (
    <main className="flex min-h-dvh flex-col bg-hero px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-8 text-white">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <Round
          label="Retour"
          tone="hero"
          onClick={() => {
            if (sent) {
              send.reset()
              verify.reset()
              setCode('')
            } else navigate(-1)
          }}
        >
          <ArrowLeft size={22} />
        </Round>
        <Logo className="mt-8 h-16 self-start" />
        <h1 className="mt-8 text-[40px] leading-[0.95] font-extrabold tracking-[-0.03em]">
          {sent ? 'Regarde tes emails' : 'Entre avec ton email'}
        </h1>
        <p className="mt-3 text-lg">
          {sent
            ? `Un code à six chiffres vient de partir vers ${email}.`
            : 'Pas de mot de passe à retenir, on t’envoie un code.'}
        </p>
        <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
          {sent ? (
            <input
              key="code"
              aria-label="Code à six chiffres"
              className={`${INPUT} text-center text-3xl tracking-[0.3em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              // biome-ignore lint/a11y/noAutofocus: seul champ de l'étape
              autoFocus
              value={code}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '')
                setCode(digits)
                if (digits.length === 6 && !verify.isPending) check(digits)
              }}
            />
          ) : (
            <input
              key="email"
              aria-label="Adresse email"
              className={INPUT}
              type="email"
              autoComplete="email"
              placeholder="camille@exemple.fr"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
          {error && (
            <p role="alert" className="font-semibold text-sun">
              {error.message}
            </p>
          )}
          <Primary type="submit" disabled={send.isPending || verify.isPending}>
            {sent ? 'Entrer' : 'Recevoir mon code'}
          </Primary>
        </form>
        {sent && (
          <button
            type="button"
            onClick={() => send.mutate(email)}
            className="mt-4 h-12 self-center rounded-full px-4 font-bold text-white underline underline-offset-4"
          >
            Renvoyer un code
          </button>
        )}
        {send.data?.devCode && (
          <p className="mt-2 text-center">
            Mode développement, ton code : <strong>{send.data.devCode}</strong>
          </p>
        )}
      </div>
    </main>
  )
}
