import type { ReactNode } from 'react'

interface Token {
  marker: '**' | '~~' | '*' | '_'
  tag: 'strong' | 'del' | 'em'
}

const TOKENS: Token[] = [
  { marker: '**', tag: 'strong' },
  { marker: '~~', tag: 'del' },
  { marker: '*', tag: 'em' },
  { marker: '_', tag: 'em' },
]

function isSingleAsterisk(text: string, index: number): boolean {
  return text[index] === '*' && text[index - 1] !== '*' && text[index + 1] !== '*'
}

function findClosingMarker(text: string, start: number, token: Token): number {
  for (let index = start; index < text.length; index++) {
    if (text.startsWith(token.marker, index)) {
      if (token.marker === '*' && !isSingleAsterisk(text, index)) continue
      return index
    }
  }
  return -1
}

function renderToken(tag: Token['tag'], content: ReactNode[], key: string): ReactNode {
  if (tag === 'strong') return <strong key={key}>{content}</strong>
  if (tag === 'del') return <del key={key}>{content}</del>
  return <em key={key}>{content}</em>
}

/** Render the small, safe formatting subset supported by card titles. */
export function formatCardTitle(text: string): ReactNode[] {
  const output: ReactNode[] = []
  let plainStart = 0
  let index = 0

  while (index < text.length) {
    const token = TOKENS.find((candidate) => {
      if (!text.startsWith(candidate.marker, index)) return false
      return candidate.marker !== '*' || isSingleAsterisk(text, index)
    })

    if (!token) {
      index++
      continue
    }

    const closing = findClosingMarker(text, index + token.marker.length, token)
    if (closing === -1 || closing === index + token.marker.length) {
      index += token.marker.length
      continue
    }

    if (index > plainStart) output.push(text.slice(plainStart, index))
    const inner = text.slice(index + token.marker.length, closing)
    output.push(renderToken(token.tag, formatCardTitle(inner), `${index}-${closing}`))
    index = closing + token.marker.length
    plainStart = index
  }

  if (plainStart < text.length) output.push(text.slice(plainStart))
  return output
}

export function FormattedText({ text }: { text: string }) {
  return <>{formatCardTitle(text)}</>
}
