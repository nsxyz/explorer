import { useExplorerPlatform } from '../platform';
import { PhysicsCamera } from '../physics/PhysicsCamera';
import { useSimulation } from '../physics/useSimulation';
import { SimulationControls } from '../physics/SimulationControls';
import { PhysicsOverlay } from '../physics/PhysicsOverlay';
import { t } from '../messages';
import { useCallback, useMemo, useRef, useState } from 'react';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { initialQuality, QUALITY } from '../performance/renderQuality';
import type { AssetStatus } from '../performance/ModelAssetStore';
import { RendererBoundary } from './RendererBoundary';
import { readSafeRendering, rememberSafeRendering } from '../performance/renderBudget';
import type { PreparationStatus } from '../performance/ModelRuntime';
import { ModelRuntime, PERFORMANCE_CANVAS } from '../performance/ModelRuntime';
import { Canvas } from '@react-three/fiber';
import type { SpatialDocument } from '../model/SpatialDocument';
import { dimensionsFromNodes } from '../model/room';
import { XyzCornerGrid } from './XyzCornerGrid';
import { Lighting, lightNodes } from './Lighting';
import { LightSourceMarker } from './LightSourceMarker';
import { SpatialScene } from './SpatialScene';
import { nodesForRoomSizing } from './roomSizing';
import { cameraClipPlanes, cameraSceneScale } from './cameraScale';
import { ViewPointControls } from './ViewPointControls';
import { ViewPointMarker } from './ViewPointMarker';
import { useMobileViewport } from '../ui/useMobileViewport';
import { useViewPointTour } from './useViewPointTour';
import { viewPoints } from './viewPoints';
import type { OrbitControls as OrbitControlType } from 'three-stdlib';
import type { PerspectiveCamera as ThreePerspectiveCamera, WebGLRenderer } from 'three';
import { cameraNodeForSelection } from './cameraSelection';
import { CameraClipController } from './CameraClipController';
import { EditorSelectionControls } from './EditorSelectionControls';
import { SelectionBounds } from './SelectionBounds';
import type { AxisName } from '../nsxyzdsl/types';
import type { LinearStepChoice, RotationStep } from '../ui/SelectedNodeInspector';

interface SceneRootProps {
  initialViewPoint?: number;
  onViewPointChange?: (index: number) => void;
  forceTour?: boolean;
  document: SpatialDocument;
  selectedNodeId?: string;
  onSelectNode?: (id: string | undefined) => void;
  editorMode: boolean;
  selectedNodeCanEdit: boolean;
  editorLinearStep: number;
  editorRotationStep: RotationStep;
  linearStepChoice: LinearStepChoice;
  onLinearStepChoiceChange: (choice: LinearStepChoice) => void;
  onRotationStepChange: (step: RotationStep) => void;
  onMoveNode: (axis: AxisName, delta: number) => void;
  onResizeNode: (axis: AxisName, delta: number) => void;
  onRotateNode: (axis: AxisName, delta: number) => void;
  onCreateNode: (position: [number, number, number]) => void;
}

const DEFAULT_ORBIT_TARGET: [number, number, number] = [8, 2, 3];
// Start outside the room-sized local draft, with space to see its full extent.
// Keep this stable across source edits so authoring does not reset navigation.
const DEFAULT_CAMERA_POSITION: [number, number, number] = [30, 24, 36];

export function SceneRoot({ initialViewPoint = 0, onViewPointChange, forceTour = false, document: authoredDocument, selectedNodeId, onSelectNode, editorMode, selectedNodeCanEdit, editorLinearStep, editorRotationStep, linearStepChoice, onLinearStepChoiceChange, onRotationStepChange, onMoveNode, onResizeNode, onRotateNode, onCreateNode }: SceneRootProps) {
  const physics = useSimulation(authoredDocument);
  const spatialDocument = physics.document;
  const [quality] = useState(initialQuality);
  const [safe, setSafe] = useState(readSafeRendering);
  const [rendererGeneration, setRendererGeneration] = useState(0);
  const [preparation, setPreparation] = useState<PreparationStatus>('loading');
  const [modelRetry, setModelRetry] = useState(0);
  const retryRenderer = () => {
    rememberSafeRendering(); setSafe(true); setPreparation('loading'); setRendererGeneration(value => value + 1);
  };
  const onPreparation = useCallback((status: PreparationStatus) => {
    setPreparation(status);
    if (status === 'context-lost') setSafe(true);
  }, []);
  const platform = useExplorerPlatform();
  const mobile = useMobileViewport();
  const [assetStatus, setAssetStatus] = useState<AssetStatus>();
  const cameraSizingNodes = useMemo(() => nodesForRoomSizing(authoredDocument), [authoredDocument]);
  const roomDimensions = dimensionsFromNodes(cameraSizingNodes);
  const [modelPrecisionScales, setModelPrecisionScales] = useState<Record<string, number>>({});
  const handleModelPrecisionScaleChange = useCallback((id: string, scale: number | undefined) => {
    setModelPrecisionScales((current) => {
      if (scale === undefined) {
        if (!(id in current)) return current;
        const next = { ...current };
        delete next[id];
        return next;
      }
      if (current[id] === scale) return current;
      return { ...current, [id]: scale };
    });
  }, []);
  const selectedNode = useMemo(
    () => {
      const node = cameraNodeForSelection(spatialDocument, selectedNodeId);
      const precisionScale = node && modelPrecisionScales[node.id];
      return node && precisionScale ? {
        ...node,
        metadata: { ...node.metadata, cameraPrecisionScale: precisionScale },
      } : node;
    },
    [modelPrecisionScales, selectedNodeId, spatialDocument],
  );
  const lights = useMemo(() => lightNodes(spatialDocument), [spatialDocument]);
  const points = useMemo(() => viewPoints(spatialDocument), [spatialDocument]);
  const orbitRef = useRef<OrbitControlType>(null);
  const tour = useViewPointTour(authoredDocument, points.length, mobile, editorMode, forceTour, initialViewPoint, onViewPointChange);
  const pointIndex = tour.index;
  const point = pointIndex === undefined ? undefined : points[pointIndex];
  const cameraMode = point ? 'pov' : 'orbit';
  // A thin editor selection must not carry its tiny near plane into a room tour:
  // it loses depth precision and makes closely spaced model surfaces z-fight.
  const sceneScale = cameraSceneScale(cameraSizingNodes, point ? undefined : selectedNode, DEFAULT_CAMERA_POSITION);
  const selectionBounds = point ? undefined : selectedNode?.bounds;
  const clips = cameraClipPlanes(sceneScale, cameraSizingNodes, DEFAULT_CAMERA_POSITION, selectionBounds);
  const orbitTarget = useMemo(() => {
    return selectedNode?.transform.position ?? DEFAULT_ORBIT_TARGET;
  }, [selectedNode]);

  const invalidateRef = useRef<() => void>(() => {});
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const diagnostics = import.meta.env.DEV && new URLSearchParams(location.search).has('renderDiagnostics');
  const cameraRef = useRef<ThreePerspectiveCamera>(null);

  return (
    <div className="scene-viewport">
    <SimulationControls runtime={physics} />
    <div className="scene-surface">
    <RendererBoundary key={rendererGeneration} onRetry={retryRenderer}>
    <Canvas
      className="scene-canvas"
      {...PERFORMANCE_CANVAS}
      shadows={!safe}
      gl={{ antialias: quality !== 'low' && !safe }}
      dpr={[1, safe ? 1 : QUALITY[quality].dpr]}
      fallback={<div className="scene-preparation" role="alert">{t("This browser could not start WebGL. Try another browser or device.")}</div>}
      onCreated={({ invalidate, gl }) => { invalidateRef.current = invalidate; rendererRef.current = gl; }}
      onPointerMissed={() => {
        if (cameraMode === 'orbit') onSelectNode?.(undefined);
      }}
    >
      <ModelRuntime transport={platform.modelTransport} onPreparation={onPreparation} retry={modelRetry} onStatus={platform.onAssetStatus ?? (import.meta.env.DEV ? setAssetStatus : undefined)}>
      {platform.sceneExtras?.(spatialDocument)}
      <color attach="background" args={['#151820']} />
      <PerspectiveCamera ref={cameraRef} makeDefault position={DEFAULT_CAMERA_POSITION} fov={45} near={clips.near} far={clips.far} />
      <Lighting document={spatialDocument} />
      <PhysicsOverlay simulation={physics.simulation} />
      {editorMode && <XyzCornerGrid {...roomDimensions} />}
      <SpatialScene renderContent={platform.renderContent ? node => platform.renderContent!(node, onSelectNode, cameraMode === 'orbit') : undefined} document={spatialDocument} selectedNodeId={selectedNodeId} onSelectNode={onSelectNode} selectionEnabled={cameraMode === 'orbit'} tourMode={Boolean(point)} onPrecisionScaleChange={handleModelPrecisionScaleChange}/>
      {editorMode && !point && points.map(node => (
        <ViewPointMarker key={node.id} node={node} selected={node.id === selectedNodeId} onSelect={onSelectNode} />
      ))}
      {editorMode && !point && lights.map(node => (
        <LightSourceMarker key={node.id} node={node} selected={node.id === selectedNodeId} onSelect={onSelectNode} />
      ))}
      {selectedNode && !point && (editorMode || (!selectedNode.metadata?.viewPoint && !selectedNode.light)) ? <SelectionBounds node={selectedNode} /> : null}
      {cameraMode === 'orbit' ? <OrbitControls ref={orbitRef} makeDefault target={orbitTarget} maxPolarAngle={Math.PI} /> : null}
      <ViewPointControls point={point} orbitTarget={tour.orbitTarget} onTraverse={tour.traverse} onExit={tour.exit} />
      <PhysicsCamera simulation={physics.simulation} active={!point} />
      <CameraClipController nodes={cameraSizingNodes} scale={sceneScale} selectionBounds={selectionBounds} />
      <EditorSelectionControls
        active={editorMode && cameraMode === 'orbit'}
        canEditSelection={Boolean(selectedNodeId && selectedNodeCanEdit)}
        linearStep={editorLinearStep}
        rotationStep={editorRotationStep}
        linearStepChoice={linearStepChoice}
        onLinearStepChoiceChange={onLinearStepChoiceChange}
        onRotationStepChange={onRotationStepChange}
        onMove={onMoveNode}
        onResize={onResizeNode}
        onRotate={onRotateNode}
        onCreate={onCreateNode}
      />
      </ModelRuntime>
    </Canvas>
    {(preparation === 'error' || preparation === 'context-lost') && <div className={preparation === 'error' ? 'scene-model-error' : 'scene-preparation'} role={preparation === 'error' ? 'alert' : 'status'} aria-live="polite" data-model-preparation={preparation === 'context-lost' ? preparation : undefined} data-model-error={preparation === 'error' ? true : undefined}>
      <span>{preparation === 'context-lost' ? t("Graphics were interrupted. Recovering with reduced graphics…") : t("Some models could not be loaded. You can keep exploring or retry.")}</span>
      {import.meta.env.DEV && preparation === 'error' && assetStatus?.errors.map(error => <small key={error}>{error}</small>)}
      {preparation === 'error' && <button onClick={() => setModelRetry(value => value + 1)}>{t("Retry models")}</button>}
      {preparation === 'context-lost' && <button onClick={retryRenderer}>{t("Restart viewer")}</button>}
    </div>}
    </RendererBoundary>
    </div>
    {diagnostics && <button style={{ position: 'absolute', bottom: 100, left: 12, zIndex: 30 }} onClick={() => {
      const extension = rendererRef.current?.getContext().getExtension('WEBGL_lose_context');
      if (!extension) return;
      extension.loseContext();
      setTimeout(() => extension.restoreContext(), 1000);
    }}>{t("Test graphics recovery")}</button>}
    {(mobile ? point && points.length > 1 && (
      <nav className="view-point-overlays" aria-label={t("View point traversal")}>
        <span className="view-point-status" role="status">{t("View point")} {(pointIndex ?? 0) + 1} {t("of")} {points.length}</span>
        <button type="button" aria-label={t("Previous view point")} onClick={() => tour.traverse(-1)}>‹</button>
        <button type="button" aria-label={t("Next view point")} onClick={() => tour.traverse(1)}>›</button>
      </nav>
    ) : (
    <section className={`camera-controls camera-controls--${cameraMode}`} aria-label={t("Camera navigation")}>
      {import.meta.env.DEV && assetStatus && <small aria-label={t("Model resource usage")}>{assetStatus.ready}/{assetStatus.total} {t("models ·")} {(assetStatus.bytes / 1048576).toFixed(1)} {t("MiB estimated ·")} {assetStatus.loading} {t("loading")}</small>}
      {point ? <>
        <div role="group" aria-label={t("View point traversal")}>
          <button type="button" disabled={points.length < 2} onClick={() => tour.traverse(-1)}>{t("Previous")}</button>
          <span role="status">{t("View point")} {(pointIndex ?? 0) + 1} / {points.length}</span>
          <button type="button" disabled={points.length < 2} onClick={() => tour.traverse(1)}>{t("Next")}</button>
          {tour.exit && <button type="button" onClick={tour.exit}>{t("Exit tour")}</button>}
        </div>
        <p>{t("Drag to look around · Previous/Next to traverse · ↑/↓ previous/next")}{tour.exit ? t(" · Esc exit.") : ''}</p>
      </> : <>
        {points.length > 0 && <button type="button" onClick={() => tour.start(orbitRef.current?.target.toArray() as [number, number, number] | undefined)}>{t("Start tour ·")} {points.length} {t("view points")}</button>}
        <p>{editorMode ? t("Ctrl/Cmd + wheel rotate \u00b7 +/\u2212 resize all \u00b7 X/Y/Z resize axis \u00b7 Shift decreases \u00b7 [ step fine/coarse \u00b7 ] angle fine/coarse \u00b7") + " " : ''}{t("Cmd/Ctrl + click to select")}</p>
      </>}
    </section>
    ))}
    </div>
  );
}
