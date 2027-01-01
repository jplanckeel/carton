// Dessine l'aperçu du lien affiché par WhatsApp, Messages, etc.
import { fileURLToPath } from 'node:url'
import { createCanvas, GlobalFonts, type SKRSContext2D } from '@napi-rs/canvas'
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

type Point = [x: number, y: number]

// De haut en bas : dessus, côté, épaisseur.
const PILE = [
  { top: '#FFC93C', side: '#F2542D', shade: '#B73F22', height: 46 },
  { top: '#5FD0C5', side: '#2F9C93', shade: '#23766F', height: 40 },
  { top: '#F0A6DC', side: '#C8629F', shade: '#984A78', height: 58 },
  { top: '#8FB0FF', side: '#2559AE', shade: '#1C4384', height: 44 },
]

/** L'aperçu du lien en PNG (1200 × 630). */
export function drawPreview({ kicker, title, detail }: Card): Promise<Buffer> {
  const canvas = createCanvas(WIDTH, HEIGHT)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#35246B'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  drawPile(ctx, 905, 560)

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

/** Les boîtes couchées, vues de trois quarts, puis un pion. */
function drawPile(ctx: SKRSContext2D, cx: number, bottom: number) {
  const size = 185
  const tilt = 0.46
  const turns = [0.1, -0.08, 0.05, -0.11]
  let base = bottom - size * Math.SQRT2 * tilt
  for (const [i, box] of [...PILE.entries()].reverse()) {
    const angle = Math.PI / 4 + (turns[i] ?? 0)
    // Coin du carré en perspective cavalière, à la hauteur voulue.
    const corner = (u: number, v: number, up: number): Point => [
      cx + size * (u * Math.cos(angle) - v * Math.sin(angle)),
      base + size * (u * Math.sin(angle) + v * Math.cos(angle)) * tilt - up,
    ]
    const h = box.height
    fill(ctx, box.side, [corner(-1, 1, h), corner(1, 1, h), corner(1, 1, 0), corner(-1, 1, 0)])
    fill(ctx, box.shade, [corner(1, 1, h), corner(1, -1, h), corner(1, -1, 0), corner(1, 1, 0)])
    fill(ctx, box.top, [corner(1, 1, h), corner(-1, 1, h), corner(-1, -1, h), corner(1, -1, h)])
    base -= h
  }
  drawPawn(ctx, cx, base + 14, 128)
}

/** Le pion du logo, posé sur (x, y). Sa moitié droite est dans l'ombre. */
function drawPawn(ctx: SKRSContext2D, x: number, y: number, height: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(height / 20.5, height / 20.5)
  for (const [color, left] of [
    ['#FFFFFF', -10],
    ['#DDD6F0', 0],
  ] as const) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(left, -21, 20, 22)
    ctx.clip()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(0, -16.3, 4.2, 0, 2 * Math.PI)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(-2.7, -13.1)
    ctx.quadraticCurveTo(-6.9, -10, -8.3, 0)
    ctx.lineTo(8.3, 0)
    ctx.quadraticCurveTo(6.9, -10, 2.7, -13.1)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

function fill(ctx: SKRSContext2D, color: string, points: Point[]) {
  ctx.fillStyle = color
  ctx.beginPath()
  for (const p of points) ctx.lineTo(...p)
  ctx.closePath()
  ctx.fill()
}
