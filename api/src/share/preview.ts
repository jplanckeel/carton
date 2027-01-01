// Dessine l'aperçu du lien affiché par WhatsApp, Messages, etc.
import { fileURLToPath } from 'node:url'
import { createCanvas, GlobalFonts, Path2D, type SKRSContext2D } from '@napi-rs/canvas'
import { NAME } from '../site.ts'

const WIDTH = 1200
const HEIGHT = 630
const MARGIN = 72

for (const weight of [600, 800]) {
  const file = fileURLToPath(new URL(`./fonts/Gabarito-${weight}.ttf`, import.meta.url))
  if (!GlobalFonts.registerFromPath(file, `Gabarito ${weight}`)) throw new Error(`police illisible : ${file}`)
}

export interface Card {
  /** « Jérémy t’invite à jouer » */
  kicker: string
  /** « Vendredi 15 janvier », coupé en lignes au besoin */
  title: string
  /** « Chez Jérémy, à 20 h » */
  detail: string
}

// Le logo, pour un fond violet. Source : brand/generer.py
const HANDLE = 'M150 260V166a106 106 0 0 1 212 0V260'
const BAG = 'M66 246H446L420 428a36 36 0 0 1-36 32H128a36 36 0 0 1-36-32z'
const HEM = 'M66 246H446L440 286H72z'
const PAWN = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H3.7c1-6.9 2.6-11.4 5.6-13.1A4.2 4.2 0 0 1 12 1.5z'
const HALF = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H12z'
const PAWNS = [
  { color: '#FF8A6B', x: 172, y: 306, turn: -12, scale: 8.8 },
  { color: '#5FD0C5', x: 340, y: 306, turn: 12, scale: 8.8 },
  { color: '#FFFFFF', x: 256, y: 300, turn: 0, scale: 10.4 },
]

/** L'aperçu du lien en PNG (1200 × 630). */
export function drawPreview({ kicker, title, detail }: Card): Promise<Buffer> {
  const canvas = createCanvas(WIDTH, HEIGHT)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#35246B'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  drawLogo(ctx, 660, 62, 1)

  let y = MARGIN + 34
  const write = (text: string, weight: 600 | 800, size: number, color: string, maxWidth: number) => {
    ctx.font = `${size}px "Gabarito ${weight}"`
    ctx.fillStyle = color
    for (const line of wrap(ctx, text, maxWidth)) {
      ctx.fillText(line, MARGIN, y + Math.trunc(size * 0.35))
      y += Math.trunc(size * 1.02)
    }
  }
  write(kicker, 600, 38, '#FFFFFF', 560)
  y += 52
  write(title, 800, 98, '#FFFFFF', 600)
  y += 2
  write(detail, 600, 38, '#D5CDF2', 560)
  y = HEIGHT - MARGIN - 6
  write(NAME, 800, 54, '#FFC93C', 400)
  return canvas.encode('png')
}

/** Coupe aux espaces ordinaires seulement : une espace insécable garde les mots ensemble. */
function wrap(ctx: SKRSContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ').filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word
    if (line && ctx.measureText(longer).width > maxWidth) {
      lines.push(line)
      line = word
    } else line = longer
  }
  if (line) lines.push(line)
  return lines
}

/** Trois pions qui dépassent d'un sac, dans un carré de 512 posé en (x, y). */
function drawLogo(ctx: SKRSContext2D, x: number, y: number, scale: number) {
  const fill = (path: string, color: string, alpha = 1) => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    ctx.fill(new Path2D(path))
    ctx.globalAlpha = 1
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.strokeStyle = '#FFC93C'
  ctx.lineWidth = 28
  ctx.stroke(new Path2D(HANDLE))
  for (const pawn of PAWNS) {
    ctx.save()
    ctx.translate(pawn.x, pawn.y)
    ctx.rotate((pawn.turn * Math.PI) / 180)
    ctx.scale(pawn.scale, pawn.scale)
    ctx.translate(-12, -22)
    fill(PAWN, pawn.color)
    fill(HALF, '#1C0E3B', 0.13)
    ctx.restore()
  }
  fill(BAG, '#FFC93C')
  fill(HEM, '#1C0E3B', 0.24)
  ctx.restore()
}
