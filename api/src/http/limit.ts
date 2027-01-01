/**
 * Compte les essais par clé sur une fenêtre glissante, en mémoire. Suffisant
 * pour une instance ; à remplacer si Carton tourne sur plusieurs.
 */
export class Limiter {
  readonly #hits = new Map<string, { times: number[]; per: number }>()
  #lastSweep = Date.now()

  /** Note un essai et dit s'il est permis : au plus `max` par période de `per` millisecondes. */
  allow(key: string, max: number, per: number): boolean {
    const now = Date.now()
    if (now - this.#lastSweep > 10 * 60_000) this.#sweep(now)
    const times = (this.#hits.get(key)?.times ?? []).filter((t) => now - t < per)
    const ok = times.length < max
    if (ok) times.push(now)
    this.#hits.set(key, { times, per })
    return ok
  }

  #sweep(now: number) {
    for (const [key, { times, per }] of this.#hits) if (now - (times.at(-1) ?? 0) >= per) this.#hits.delete(key)
    this.#lastSweep = now
  }
}

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
