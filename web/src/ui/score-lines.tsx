import { type FormEvent, useState } from 'react'
import { useScoreLines } from '@/lib/api'
import type { Game } from '@/lib/types'
import { Primary, Sheet, useToast } from './kit'

/** Ce qu'on compte à la fin d'un jeu, écrit par la personne qui l'a. */
export function ScoreLinesSheet({ game, onClose }: { game: Game; onClose: () => void }) {
  const [text, setText] = useState(game.scoreLines?.join('\n') ?? '')
  const save = useScoreLines()
  const toast = useToast()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate(
      { id: game.id, lines: text.split('\n') },
      {
        onSuccess: () => {
          toast('C’est noté sur la fiche de score')
          onClose()
        },
      },
    )
  }
  return (
    <Sheet title={`Compter les points de ${game.name}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <p>Recopie ce que la règle fait compter. Ce que ça vaut va entre parenthèses.</p>
        <label className="flex flex-col gap-1 rounded-field bg-soft px-4 py-2.5 text-label text-sec">
          Une ligne par score, quinze au plus
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            maxLength={1000}
            placeholder={'Cartes\nPièces (1 point pour 3)\nMalus (−1 chacun)'}
            className="resize-none border-0 bg-transparent p-0 text-body font-medium text-ink outline-none"
          />
        </label>
        {save.error && (
          <p role="alert" className="font-semibold">
            {save.error.message}
          </p>
        )}
        <Primary type="submit" disabled={save.isPending}>
          Enregistrer
        </Primary>
      </form>
    </Sheet>
  )
}

/** « Trésor (1 point pour 3 pièces) » : ce que ça vaut s'écrit en petit, dessous. */
export function LineName({ text, className, worth }: { text: string; className: string; worth: string }) {
  const [, name = text, value] = /^(.+?)\s*\((.+)\)$/.exec(text) ?? []
  return (
    <>
      <span className={`block font-bold ${className}`}>{name}</span>
      {value && <span className={`block font-normal text-sec ${worth}`}>{value}</span>}
    </>
  )
}
