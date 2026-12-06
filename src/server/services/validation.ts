import { isColumnType, isUrgency } from '../../shared/types/index'
import type { MemberRole, Urgency } from '../../shared/types/index'
import { config } from '../config'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export class ValidationError extends Error {}

function fail(message: string): never {
  throw new ValidationError(message)
}

export function validateEmail(value: unknown): string {
  if (typeof value !== 'string' || !EMAIL_RE.test(value.trim()) || value.length > 254) {
    fail('A valid email address is required.')
  }
  return value.trim().toLowerCase()
}

export function validateName(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length < 1 || value.trim().length > 120) {
    fail('Name must be between 1 and 120 characters.')
  }
  return value.trim()
}

export function validatePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 8 || value.length > 512) {
    fail('Password must be between 8 and 512 characters.')
  }
  return value
}

export function validateInvitationToken(value: unknown): string {
  if (typeof value !== 'string' || value.length < 16 || value.length > 512) {
    fail('Invalid invitation token.')
  }
  return value
}

export function validateRoomName(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length < 1 || value.trim().length > 120) {
    fail('Room name must be between 1 and 120 characters.')
  }
  return value.trim()
}

export function validateCardTitle(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length < 1 || value.trim().length > config.cardTitleMaxLength) {
    fail(`Card title must be between 1 and ${config.cardTitleMaxLength} characters.`)
  }
  return value.trim()
}

export function validateColumnType(value: unknown): string {
  if (!isColumnType(value)) {
    fail('Invalid column.')
  }
  return value
}

export function validateUrgency(value: unknown): Urgency | null {
  if (value === null || value === undefined || value === '') return null
  if (!isUrgency(value)) {
    fail('Invalid urgency.')
  }
  return value
}

export function validateCardNotes(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') {
    fail('Invalid card notes.')
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  if (trimmed.length > 2000) {
    fail('Card notes must be at most 2000 characters.')
  }
  return trimmed
}

export function validateBlockReason(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') {
    fail('Invalid block reason.')
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  if (trimmed.length > 500) {
    fail('Block reason must be at most 500 characters.')
  }
  return trimmed
}

export function validateMemberRole(value: unknown): MemberRole {
  if (value === 'editor' || value === 'viewer') {
    return value
  }
  fail('Invalid member role.')
}

export function validateId(value: unknown, label = 'ID'): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    fail(`Invalid ${label}.`)
  }
  return value
}

export function validatePosition(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail('Invalid position.')
  }
  return value
}
