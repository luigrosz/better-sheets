import type { MemberRole, Role } from '../shared/types/index'

export function siteRoleLabel(role: Role): string {
  return role === 'admin' ? 'Administrador' : 'Usuário'
}

export function memberRoleLabel(role: MemberRole): string {
  switch (role) {
    case 'owner':
      return 'Proprietário'
    case 'editor':
      return 'Editor'
    case 'viewer':
      return 'Leitor'
  }
}
