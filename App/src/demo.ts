import type { VaultNode } from './model';

/** Only metadata for the current build is embedded. Importing the pack is opt-in. */
export const IS_DEMO: boolean = import.meta.env.HV_DEMO;
export const REFERENCE_INDEX: Pick<VaultNode, 'id' | 'title' | 'epoch' | 'tags'>[] = import.meta.env.HV_REFERENCE_INDEX;
/** Old node IDs and the IDs their records moved to. */
export const REFERENCE_ALIASES: { legacyId: string; canonicalId: string }[] = import.meta.env.HV_REFERENCE_ALIASES;
export const PACK_NAME = IS_DEMO ? 'Demo knowledge base' : 'Reference knowledge base';
