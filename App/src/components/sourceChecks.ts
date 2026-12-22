import { createContext } from 'react';
import type { SourceCheck } from '../model';

export const SourceChecksContext = createContext<ReadonlyMap<string, readonly SourceCheck[]>>(new Map());
