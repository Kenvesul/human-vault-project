import type { EvidenceTier } from '../../model';

export function tierClass(tier: EvidenceTier): string {
  if (tier === 'Physically replicated') return 'replicated';
  if (tier === 'Expert reviewed') return 'reviewed';
  if (tier === 'Internally consistent') return 'consistent';
  return 'draft';
}
