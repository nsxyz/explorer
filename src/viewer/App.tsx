import type { RejectedTransaction } from './transactions/types';
import { VisibilityLightingToggle } from './ui/VisibilityLightingToggle';
import { t } from './messages';
import { useMobileViewport } from './ui/useMobileViewport';
import { EditorLayout } from './ui/EditorLayout';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { appendProspectiveObjectDeclaration, canEditDeclarationLine, moveDeclarationPath, resizeDeclarationPath, rotateDeclarationPath, updateDeclarationProperty } from './nsxyzdsl/editNsxyzDslSource';
import type { AxisName } from './nsxyzdsl/types';
import { createSpatialDocument } from './model/createSpatialDocument';
import {
  findNodeById,
  findNodeByLineNumber,
  findNodePathById,
  lineNumberForNode,
  sceneHighlightIdForNode,
  selectionTargetForNodeId,
} from './selection';
import { SceneRoot } from './scene/SceneRoot';
import { composeTransactionSources } from './transactions/composeTransactionSources';
import { NsxyzDslDrawer } from './ui/NsxyzDslDrawer';
import { linearTransformStepForNode } from './model/transformStep';
import type { LinearStepChoice, RotationStep } from './ui/SelectedNodeInspector';

interface LineChangeSummary {
  added: number;
  removed: number;
}

function countLines(source: string): Map<string, number> {
  const counts = new Map<string, number>();

  source
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => counts.set(line, (counts.get(line) ?? 0) + 1));

  return counts;
}

function summarizeLineChanges(originalSource: string, nextSource: string): LineChangeSummary {
  const originalLines = countLines(originalSource);
  const nextLines = countLines(nextSource);
  let added = 0;
  let removed = 0;

  nextLines.forEach((count, line) => {
    added += Math.max(0, count - (originalLines.get(line) ?? 0));
  });

  originalLines.forEach((count, line) => {
    removed += Math.max(0, count - (nextLines.get(line) ?? 0));
  });

  return { added, removed };
}

export interface ExplorerAppProps {
  initialSource?: string;
  remote?: { source: string; streams: { declarations: string }[]; rejected: RejectedTransaction[] };
  editorRequest?: number;
  onStateChange?: (state: { source: string; editing: boolean }) => void;
}
export default function App({ initialSource = '', remote, editorRequest = 0, onStateChange }: ExplorerAppProps = {}) {
  const [authoringSource, setAuthoringSource] = useState(initialSource);
  const [sourceOpenRequest, setSourceOpenRequest] = useState(0);
  const isMobileViewport = useMobileViewport();
  const [requestedAppMode, setAppMode] = useState<'viewer' | 'editor'>(editorRequest ? 'editor' : 'viewer');
  const appMode = isMobileViewport ? 'viewer' : requestedAppMode;
  const [drawerOpen, setDrawerOpen] = useState(Boolean(editorRequest));
  useEffect(() => { if (editorRequest) { setAppMode('editor'); setDrawerOpen(true); setSourceOpenRequest(value => value + 1); } }, [editorRequest]);
  useEffect(() => { onStateChange?.({ source: authoringSource, editing: appMode === 'editor' }); }, [authoringSource, appMode, onStateChange]);
  useEffect(() => {
    if (isMobileViewport) {
      setAppMode('viewer');
      setDrawerOpen(false);
    }
  }, [isMobileViewport]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | undefined>();
  const [selectedLeafNodeId, setSelectedLeafNodeId] = useState<string | undefined>();
  const [selectedSceneHighlightNodeId, setSelectedSceneHighlightNodeId] = useState<string | undefined>();
  const [selectedLineNumber, setSelectedLineNumber] = useState<number | undefined>();
  const [linearStepChoice, setLinearStepChoice] = useState<LinearStepChoice>('auto');
  const [rotationStep, setRotationStep] = useState<RotationStep>(1);
  useEffect(() => {
    if (appMode === 'viewer') {
      setDrawerOpen(false);
    }
  }, [appMode]);

  const remoteBaselineSource = remote ? initialSource : '';
  const hasRemoteBaseline = Boolean(remoteBaselineSource.trim());
  const hasAuthoringEdits = authoringSource !== initialSource;
  const authoringChangeSummary = useMemo(
    () => summarizeLineChanges(initialSource, authoringSource),
    [authoringSource, initialSource],
  );
  const renderedSource = useMemo(
    () => remote && hasAuthoringEdits ? composeTransactionSources(authoringSource, remote.streams) : remote?.source ?? authoringSource,
    [authoringSource, remote, hasAuthoringEdits],
  );
  const document = useMemo(() => createSpatialDocument(renderedSource), [renderedSource]);
  const viewerDocument = useMemo(() => remote && hasAuthoringEdits ? createSpatialDocument(remote.source) : document,
    [remote, hasAuthoringEdits, document]);

  const selectedNode = useMemo(
    () => findNodeById(document.nodes, selectedNodeId) ?? findNodeByLineNumber(document.nodes, selectedLineNumber),
    [document.nodes, selectedLineNumber, selectedNodeId],
  );
  const selectedNodeLineNumber = lineNumberForNode(selectedNode) ?? selectedLineNumber;
  const selectedHierarchyPath = useMemo(() => {
    const leafPath = findNodePathById(document.nodes, selectedLeafNodeId);

    if (selectedNode && leafPath.some((node) => node.id === selectedNode.id)) {
      return leafPath;
    }

    return selectedNode ? findNodePathById(document.nodes, selectedNode.id) : [];
  }, [document.nodes, selectedLeafNodeId, selectedNode]);
  const selectedSceneNodeId = sceneHighlightIdForNode(document.nodes, selectedNode) ?? selectedSceneHighlightNodeId ?? selectedNodeId;
  const selectedNodeCanEdit = selectedNodeLineNumber !== undefined && canEditDeclarationLine(authoringSource, selectedNodeLineNumber);

  const handleAuthoringSourceChange = useCallback((nextSource: string) => {
    setAuthoringSource(nextSource);
  }, []);

  const handleModeChange = useCallback((mode: 'viewer' | 'editor') => {
    if (isMobileViewport && mode === 'editor') return;
    setAppMode(mode);

    if (mode === 'editor') {
      setDrawerOpen(true);
    }
  }, [isMobileViewport]);

  const handleSelectNode = useCallback((id: string | undefined) => {
    if (id === undefined) {
      setSelectedNodeId(undefined);
      setSelectedLeafNodeId(undefined);
      setSelectedSceneHighlightNodeId(undefined);
      setSelectedLineNumber(undefined);
      return;
    }

    const targetNode = selectionTargetForNodeId(document.nodes, id);

    setSelectedLeafNodeId(id);
    setSelectedSceneHighlightNodeId(id);
    setSelectedNodeId(targetNode?.id ?? id);
    setSelectedLineNumber(lineNumberForNode(targetNode));
  }, [document.nodes]);

  const handleSelectHierarchyNode = useCallback((id: string) => {
    const targetNode = findNodeById(document.nodes, id);

    setSelectedNodeId(targetNode?.id ?? id);
    setSelectedLineNumber(lineNumberForNode(targetNode));
  }, [document.nodes]);

  const handleSelectExactNode = useCallback((id: string) => {
    const targetNode = findNodeById(document.nodes, id);

    setSelectedLeafNodeId(id);
    setSelectedSceneHighlightNodeId(sceneHighlightIdForNode(document.nodes, targetNode));
    setSelectedNodeId(targetNode?.id ?? id);
    setSelectedLineNumber(lineNumberForNode(targetNode));
  }, [document.nodes]);

  const editSelectedDeclaration = useCallback((edit: (source: string, lineNumber: number) => string) => {
    if (selectedNodeLineNumber === undefined) {
      return;
    }

    setAuthoringSource((source) => edit(source, selectedNodeLineNumber));
  }, [selectedNodeLineNumber]);

  const moveSelectedDeclaration = useCallback((axis: AxisName, delta: number) => {
    editSelectedDeclaration((source, lineNumber) => moveDeclarationPath(source, lineNumber, axis, delta));
  }, [editSelectedDeclaration]);

  const resizeSelectedDeclaration = useCallback((axis: AxisName, delta: number) => {
    editSelectedDeclaration((source, lineNumber) => resizeDeclarationPath(source, lineNumber, axis, delta));
  }, [editSelectedDeclaration]);

  const rotateSelectedDeclaration = useCallback((axis: AxisName, deltaDegrees: number) => {
    const inheritedRotation = selectedNode?.localTransform?.rotation ?? selectedNode?.transform.rotation;
    const inheritedRotationDegrees = inheritedRotation?.map((radian) => (radian * 180) / Math.PI) as [number, number, number] | undefined;

    editSelectedDeclaration((source, lineNumber) => rotateDeclarationPath(source, lineNumber, axis, deltaDegrees, inheritedRotationDegrees));
  }, [editSelectedDeclaration, selectedNode]);

  const updateSelectedDeclarationProperty = useCallback((key: string, value: string) => {
    editSelectedDeclaration((source, lineNumber) => updateDeclarationProperty(source, lineNumber, key, value));
  }, [editSelectedDeclaration]);

  const createProspectiveObject = useCallback((position: [number, number, number]) => {
    setAuthoringSource((source) => {
      const appended = appendProspectiveObjectDeclaration(source, position);
      setSelectedNodeId(undefined);
      setSelectedLeafNodeId(undefined);
      setSelectedSceneHighlightNodeId(undefined);
      setSelectedLineNumber(appended.lineNumber);
      return appended.source;
    });
  }, []);

  const resetAuthoringToRemote = useCallback(() => {
    if (!hasRemoteBaseline) {
      return;
    }

    if (hasAuthoringEdits && !window.confirm(t("Discard local spatial declaration edits and reset to the latest remote declarations?"))) {
      return;
    }

    setAuthoringSource(remoteBaselineSource);
  }, [hasAuthoringEdits, hasRemoteBaseline, remoteBaselineSource]);

  const editorLinearStep = linearStepChoice === 'auto'
    ? (selectedNode ? linearTransformStepForNode(selectedNode) : 0.01)
    : linearStepChoice;

  return (
    <EditorLayout editing={appMode === 'editor'}>
      <div className="page-view-controls"><VisibilityLightingToggle /></div>
      <SceneRoot
        document={appMode === 'viewer' ? viewerDocument : document}
        selectedNodeId={selectedSceneNodeId}
        onSelectNode={handleSelectNode}
        editorMode={appMode === 'editor'}
        selectedNodeCanEdit={selectedNodeCanEdit}
        editorLinearStep={editorLinearStep}
        editorRotationStep={rotationStep}
        linearStepChoice={linearStepChoice}
        onLinearStepChoiceChange={setLinearStepChoice}
        onRotationStepChange={setRotationStep}
        onMoveNode={moveSelectedDeclaration}
        onResizeNode={resizeSelectedDeclaration}
        onRotateNode={rotateSelectedDeclaration}
        onCreateNode={createProspectiveObject}
      />
      <NsxyzDslDrawer
        sourceOpenRequest={sourceOpenRequest}
        appMode={appMode}
        allowModeSwitch={!isMobileViewport}
        document={document}
        isOpen={drawerOpen}
        source={authoringSource}
        mappedTransactionSource={remoteBaselineSource}
        rejectedTransactions={remote?.rejected ?? []}
        hasRemoteBaseline={hasRemoteBaseline}
        hasAuthoringEdits={hasAuthoringEdits}
        authoringChangeSummary={authoringChangeSummary}
        onChange={handleAuthoringSourceChange}
        onModeChange={handleModeChange}
        onResetToRemote={resetAuthoringToRemote}
        selectedNodeId={selectedNode?.id}
        onSelectNode={handleSelectExactNode}
        selectedNode={selectedNode}
        selectedNodeCanEdit={selectedNodeCanEdit}
        selectionPath={selectedHierarchyPath}
        onClearSelection={() => handleSelectNode(undefined)}
        onMoveNode={moveSelectedDeclaration}
        onResizeNode={resizeSelectedDeclaration}
        onRotateNode={rotateSelectedDeclaration}
        onPathNodeSelect={handleSelectHierarchyNode}
        onNodePropertyChange={updateSelectedDeclarationProperty}
        linearStepChoice={linearStepChoice}
        rotationStep={rotationStep}
        onLinearStepChoiceChange={setLinearStepChoice}
        onRotationStepChange={setRotationStep}
      />
    </EditorLayout>
  );
}
