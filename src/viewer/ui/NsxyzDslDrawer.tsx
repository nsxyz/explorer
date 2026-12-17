import { useExplorerPlatform } from '../platform';
import { t } from '../messages';
import { WorkspacePanel } from './WorkspacePanel';
import { useEffect, type ReactNode } from 'react';
import type { SpatialDocument } from '../model/SpatialDocument';
import type { SpatialNode } from '../model/SpatialNode';
import type { AxisName } from '../nsxyzdsl/types';
import type { LinearStepChoice, RotationStep } from './SelectedNodeInspector';
import { UNIT_SCALE_DESCRIPTION } from '../model/units';
import type { RejectedTransaction } from '../transactions/types';
import { NsxyzDslEditor } from './NsxyzDslEditor';
import { NsxyzDslTreeView } from './NsxyzDslTreeView';
import { SelectedNodeInspector } from './SelectedNodeInspector';
import { usePersistentState } from './usePersistentState';

type DrawerTab = 'objects' | 'source' | 'problems';

function describeAuthoringState(
  hasRemoteBaseline: boolean,
  hasAuthoringEdits: boolean,
): string {
  if (!hasRemoteBaseline) {
    return t("Editing local spatial declarations. Use bare path numbers for metres, or d, c, and m suffixes for decimetres, centimetres, and millimetres ({units}).", { units: UNIT_SCALE_DESCRIPTION });
  }

  if (hasAuthoringEdits) {
    return t("Local draft differs from the loaded remote declarations. Edit, remove, or add declarations below.");
  }

  return t("Loaded from remote transactions. Edit, remove, or add declarations below.");
}

function summarizeChanges({ added, removed }: { added: number; removed: number }): string {
  const parts: string[] = [];

  if (added > 0) {
    parts.push(t("{count} added", { count: added }));
  }

  if (removed > 0) {
    parts.push(t("{count} removed", { count: removed }));
  }

  return parts.length > 0 ? parts.join(' · ') : t("No line changes");
}

function renderAuthoringStatus(
  hasRemoteBaseline: boolean,
  hasAuthoringEdits: boolean,
  authoringChangeSummary: { added: number; removed: number },
): ReactNode {
  if (!hasRemoteBaseline) {
    return <em className="nsxyzdsl-status-badge">{t("Local draft")}</em>;
  }

  if (hasAuthoringEdits) {
    return (
      <>
        <em className="nsxyzdsl-status-badge nsxyzdsl-status-badge-warning">{t("Modified locally")}</em>
        <span>{summarizeChanges(authoringChangeSummary)}</span>
      </>
    );
  }

  return <em className="nsxyzdsl-status-badge nsxyzdsl-status-badge-success">{t("Remote baseline loaded")}</em>;
}

interface NsxyzDslDrawerProps {
  appMode: 'viewer' | 'editor';
  allowModeSwitch?: boolean;
  document: SpatialDocument;
  isOpen: boolean;
  source: string;
  sourceOpenRequest?: number;
  mappedTransactionSource: string;
  rejectedTransactions: RejectedTransaction[];
  hasRemoteBaseline: boolean;
  hasAuthoringEdits: boolean;
  authoringChangeSummary: { added: number; removed: number };
  onChange: (source: string) => void;
  onModeChange: (mode: 'viewer' | 'editor') => void;
  onResetToRemote: () => void;
  selectedNodeId?: string;
  onSelectNode?: (id: string) => void;
  selectedNode?: SpatialNode;
  selectedNodeCanEdit: boolean;
  selectionPath: SpatialNode[];
  onClearSelection: () => void;
  onMoveNode: (axis: AxisName, delta: number) => void;
  onResizeNode: (axis: AxisName, delta: number) => void;
  onRotateNode: (axis: AxisName, delta: number) => void;
  onPathNodeSelect: (id: string) => void;
  onNodePropertyChange: (key: string, value: string) => void;
  linearStepChoice: LinearStepChoice;
  rotationStep: RotationStep;
  onLinearStepChoiceChange: (choice: LinearStepChoice) => void;
  onRotationStepChange: (step: RotationStep) => void;
}

export function NsxyzDslDrawer({
  allowModeSwitch = true,
  appMode,
  document,
  isOpen,
  source,
  mappedTransactionSource,
  rejectedTransactions,
  hasRemoteBaseline,
  hasAuthoringEdits,
  authoringChangeSummary,
  onChange,
  onModeChange,
  onResetToRemote,
  selectedNodeId,
  onSelectNode,
  selectedNode,
  selectedNodeCanEdit,
  selectionPath,
  onClearSelection,
  onMoveNode,
  onResizeNode,
  onRotateNode,
  onPathNodeSelect,
  onNodePropertyChange,
  linearStepChoice,
  rotationStep,
  onLinearStepChoiceChange,
  onRotationStepChange,
  sourceOpenRequest = 0,
}: NsxyzDslDrawerProps) {
  const [storedTab, setActiveTab] = usePersistentState<DrawerTab>('nsxyzdsl-drawer-active-tab', 'objects');
  useEffect(() => {
    if (sourceOpenRequest) setActiveTab('source');
  }, [sourceOpenRequest, setActiveTab]);
  const { examplesPanel } = useExplorerPlatform();
  const activeTab = storedTab === 'objects' || storedTab === 'problems' ? storedTab : 'source';
  const experimental = Boolean(document.physics?.bodies.length || document.renderNodes.some(node => node.geometry.deformationFrames?.length));
  const problemCount = document.diagnostics.length + rejectedTransactions.length;
  const tabs: { id: DrawerTab; label: string; count?: number }[] = [
    { id: 'objects', label: t("Objects") },
    { id: 'source', label: t("Source") },
    { id: 'problems', label: t("Problems"), count: problemCount },
  ];
  return (
    <WorkspacePanel mode={appMode} open={isOpen} allowModeSwitch={allowModeSwitch} onModeChange={onModeChange} title="nsxyz" tabs={tabs} activeTab={activeTab} onTabChange={tab => setActiveTab(tab as DrawerTab)}>
          {activeTab === 'objects' ? (
            <div className="object-workspace">
              <NsxyzDslTreeView document={document} selectedNodeId={selectedNodeId} onSelectNode={onSelectNode} />
              <SelectedNodeInspector
                node={selectedNode}
                canEdit={selectedNodeCanEdit}
                selectionPath={selectionPath}
                onClearSelection={onClearSelection}
                onMove={onMoveNode}
                onResize={onResizeNode}
                onRotate={onRotateNode}
                onPathNodeSelect={onPathNodeSelect}
                onPropertyChange={onNodePropertyChange}
                onSelectNode={(id) => onSelectNode?.(id)}
                linearStepChoice={linearStepChoice}
                rotationStep={rotationStep}
                onLinearStepChoiceChange={onLinearStepChoiceChange}
                onRotationStepChange={onRotationStepChange}
              />
            </div>
          ) : null}


          {activeTab === 'source' ? <div className="drawer-tool-section"><NsxyzDslEditor
            actions={
              <button type="button" disabled={!hasRemoteBaseline || !hasAuthoringEdits} onClick={onResetToRemote}> {t("Reset to remote")} </button>
            }
            description={describeAuthoringState(hasRemoteBaseline, hasAuthoringEdits)
              + (experimental ? t(" Deformations and dynamics are work in progress. They may change and are unsuitable for production use.") : '')}
            status={renderAuthoringStatus(
              hasRemoteBaseline,
              hasAuthoringEdits,
              authoringChangeSummary,
            )}
            value={source}
            onChange={onChange}
          />

          {mappedTransactionSource.trim().length > 0 ? (
            <details className="remote-baseline-reference">
              <summary>{t("Original remote declarations")}</summary>
              <label className="nsxyzdsl-editor nsxyzdsl-editor-readonly">
                <span>{t("Mapped spatial declarations")}</span>
                <small>{t("Current remote baseline used for reset.")}</small>
                <textarea spellCheck={false} value={mappedTransactionSource} wrap="off" readOnly />
              </label>
            </details>
          ) : null}
          {examplesPanel}
          </div> : null}

          {activeTab === 'problems' ? <div className="drawer-tool-section problems-panel">
          {problemCount === 0 ? <p className="empty-panel-message">{t("No problems detected.")}</p> : null}
          {document.diagnostics.length > 0 ? (
            <details className="diagnostics" aria-label={t("Spatial declaration diagnostics")}>
              <summary>{t("Diagnostics")}</summary>
              <ul>
                {document.diagnostics.map((diagnostic, index) => (
                  <li key={`${diagnostic.line}-${index}`}>
                    <strong>{t("Line")} {diagnostic.line}:</strong> {diagnostic.message}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          {rejectedTransactions.length > 0 ? (
            <details className="diagnostics" aria-label={t("Spatial transaction diagnostics")}>
              <summary>{t("Spatial transaction diagnostics")}</summary>
              <ul>
                {rejectedTransactions.map((rejection) => (
                  <li key={rejection.id}>
                    <strong>{rejection.id}:</strong> {rejection.memoPreview || '(empty memo)'}
                    <ul>
                      {rejection.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          </div> : null}
    </WorkspacePanel>
  );
}
