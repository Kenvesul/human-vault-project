import { lazy } from 'react';
import type { CatalogPanelProps } from './catalog/types';

export type { CurationQueueViewState } from './catalog/types';

const GlossaryCatalog = lazy(() => import('./catalog/GlossaryCatalog'));
const SourceCatalog = lazy(() => import('./catalog/SourceCatalog'));
const ReviewCatalog = lazy(() => import('./catalog/ReviewCatalog'));

export default function CatalogPanel(props: CatalogPanelProps) {
  if (props.tab === 'glossary') return <GlossaryCatalog {...props} />;
  if (props.tab === 'sources') return <SourceCatalog {...props} />;
  return <ReviewCatalog {...props} />;
}
