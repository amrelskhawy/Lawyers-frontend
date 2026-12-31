/** Lawyers and consultants work on existing fee contracts; only office staff open new ones. */
export function canCreateFeeContract(role: string | undefined): boolean {
  return role === 'ADMIN' || role === 'MODERATOR';
}
