import { createContext, useContext, type ReactNode } from 'react';
import type { SpatialDocument } from './model/SpatialDocument';
import type { SpatialNode } from './model/SpatialNode';
import type { AssetStatus } from './performance/ModelAssetStore';

/** Host adapters only; interaction, editing and simulation stay in Explorer. */
export interface ExplorerPlatform {
  examplesPanel?: ReactNode;
  modelTransport?: (url: string) => Promise<string>;
  renderContent?: (node: SpatialNode, onSelect?: (id: string) => void, selectionEnabled?: boolean) => ReactNode;
  sceneExtras?: (document: SpatialDocument) => ReactNode;
  onAssetStatus?: (status: AssetStatus) => void;
}
export const ExplorerPlatformContext = createContext<ExplorerPlatform>({});
export const useExplorerPlatform = () => useContext(ExplorerPlatformContext);
