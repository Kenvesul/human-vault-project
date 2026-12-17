import type { GlossaryEntry, ReviewRecord, SourceCheck, SourceRecord, TaxonomyProposal, Vault } from '../../model';

export interface CurationQueueViewState {
  scope: 'all' | 'node-ai' | 'glossary-ai' | 'terms' | 'taxonomy' | 'sources' | 'duplicates' | 'warnings';
  sort?: 'priority' | 'most' | 'fewest' | 'title';
  query: string;
  page: number;
}

export interface CatalogPanelProps {
  vault: Vault;
  tab: 'glossary' | 'sources' | 'reviews';
  onSaveGlossary: (entry: GlossaryEntry) => Promise<void>;
  onSaveSource: (source: SourceRecord) => Promise<void>;
  onSaveSourceCheck: (check: SourceCheck) => Promise<void>;
  onSaveReview: (review: ReviewRecord) => Promise<void>;
  onSaveTaxonomyProposal?: (proposal: TaxonomyProposal) => Promise<void>;
  onOpenNode?: (nodeId: string, version?: number | null) => void;
  onOpenGlossaryTerm?: (termId: string) => void;
  onOpenSource?: (sourceId: string) => void;
  busy: boolean;
  selectedRevisionId?: string;
  initialSearch?: string;
  curationState?: CurationQueueViewState;
  onCurationStateChange?: (state: CurationQueueViewState) => void;
  onDirtyChange?: (dirty: boolean) => void;
}
