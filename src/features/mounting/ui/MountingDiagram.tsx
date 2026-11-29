import type { AtelierDocument, FrameEdge } from '@/shared/types';
import type { MountingEvaluation } from '../lib/mountingAnalysis';
import { earToXY, invalidEarReason } from '../lib/mountingAnalysis';
import { PANEL_H_CM, PANEL_W_CM, panelWeight } from '../lib/panelWeight';

const SCALE = 1.45;
const MARGIN = 30;
const EDGE_SHORT: Record<FrameEdge, string> = { top: '顶', bottom: '底', left: '左', right: '右' };

/** 框体俯视示意：安装区、挂耳、启用支点、重心与反力中心。 */
export function MountingDiagram({ document, evaluation }: { document: AtelierDocument; evaluation: MountingEvaluation }) {
  const spec = document.mounting.spec;
  const draft = new Set(document.mounting.draftSupportIds);
  const overIds = new Set(evaluation.overLimit.map((s) => s.earId));
  const points = panelWeight(document).points;
  const W = PANEL_W_CM * SCALE;
  const H = PANEL_H_CM * SCALE;
  const px = (x: number) => MARGIN + x * SCALE;
  const py = (y: number) => MARGIN + y * SCALE;
  const zoneLine = (edge: FrameEdge, a: number, b: number, offset: number) => {
    switch (edge) {
      case 'top': return { x1: px(a), y1: MARGIN - offset, x2: px(b), y2: MARGIN - offset };
      case 'bottom': return { x1: px(a), y1: MARGIN + H + offset, x2: px(b), y2: MARGIN + H + offset };
      case 'left': return { x1: MARGIN - offset, y1: py(a), x2: MARGIN - offset, y2: py(b) };
      case 'right': return { x1: MARGIN + W + offset, y1: py(a), x2: MARGIN + W + offset, y2: py(b) };
    }
  };
  const edgeLabelAt = (edge: FrameEdge) => {
    switch (edge) {
      case 'top': return { x: px(PANEL_W_CM / 2), y: MARGIN - 20 };
      case 'bottom': return { x: px(PANEL_W_CM / 2), y: MARGIN + H + 26 };
      case 'left': return { x: MARGIN - 21, y: py(PANEL_H_CM / 2) + 3 };
      case 'right': return { x: MARGIN + W + 21, y: py(PANEL_H_CM / 2) + 3 };
    }
  };
  const reactionCenter = evaluation.supports.length && evaluation.totalN > 0
    ? {
        x: evaluation.supports.reduce((sum, s) => sum + s.x * s.shearN, 0) / evaluation.totalN,
        y: evaluation.supports.reduce((sum, s) => sum + s.y * s.shearN, 0) / evaluation.totalN,
      }
    : null;
  return <svg viewBox={`0 0 ${W + MARGIN * 2} ${H + MARGIN * 2}`} className="mount-diagram-svg" role="img" aria-label="框体支点布置示意">
    <rect x={MARGIN - 5} y={MARGIN - 5} width={W + 10} height={H + 10} rx={4} fill="none" stroke="#6b5b47" strokeWidth={4} />
    <rect x={MARGIN} y={MARGIN} width={W} height={H} fill="#f4f1e8" stroke="#c9c2b2" strokeWidth={1} />
    {(Object.keys(spec.edges) as FrameEdge[]).filter((edge) => !spec.edges[edge].loadBearing).map((edge) => {
      const line = zoneLine(edge, 0, edge === 'top' || edge === 'bottom' ? PANEL_W_CM : PANEL_H_CM, 13);
      const label = edgeLabelAt(edge);
      return <g key={edge}>
        <line {...line} stroke="#c8c4b8" strokeWidth={2.5} strokeDasharray="5 4" />
        <text x={label.x} y={label.y} textAnchor="middle" fontSize={7.5} fill="#a8a499">未承力</text>
      </g>;
    })}
    {spec.zones.map((zone) => {
      const line = zoneLine(zone.edge, zone.start, zone.end, 9);
      return <line key={zone.id} {...line} stroke="#7d9b84" strokeWidth={4.5} strokeLinecap="round" opacity={0.85} />;
    })}
    {points.map((point) => <circle key={point.id} cx={px(point.x)} cy={py(point.y)} r={point.kind === 'glass' ? 1.8 : 1.2} fill={point.kind === 'glass' ? '#b9b2a0' : '#8f9a90'} opacity={0.65} />)}
    {spec.ears.map((ear) => {
      const at = earToXY(ear);
      const invalid = invalidEarReason(spec, ear) != null;
      const chosen = !invalid && draft.has(ear.id);
      const over = overIds.has(ear.id);
      const fill = over ? '#b0483e' : chosen ? '#3f6b54' : invalid ? '#f6e3df' : '#fffefa';
      const stroke = over ? '#8c3a32' : chosen ? '#2f5544' : invalid ? '#b0584a' : '#9aa394';
      return <g key={ear.id}>
        <circle cx={px(at.x)} cy={py(at.y)} r={5} fill={fill} stroke={stroke} strokeWidth={1.4} />
        {invalid && <line x1={px(at.x) - 3.4} y1={py(at.y) + 3.4} x2={px(at.x) + 3.4} y2={py(at.y) - 3.4} stroke="#b0584a" strokeWidth={1.3} />}
      </g>;
    })}
    {evaluation.suggestions.map((suggestion) => {
      const at = earToXY({ id: suggestion.id, edge: suggestion.edge, position: suggestion.position });
      return <g key={suggestion.id} opacity={0.95}>
        <circle cx={px(at.x)} cy={py(at.y)} r={6.4} fill="none" stroke="#c08a3e" strokeWidth={1.2} strokeDasharray="3 2.4" />
        <path d={`M${px(at.x) - 3} ${py(at.y)}H${px(at.x) + 3}M${px(at.x)} ${py(at.y) - 3}V${py(at.y) + 3}`} stroke="#c08a3e" strokeWidth={1.4} />
      </g>;
    })}
    {evaluation.cg && <g>
      <circle cx={px(evaluation.cg.x)} cy={py(evaluation.cg.y)} r={5.2} fill="none" stroke="#c08a3e" strokeWidth={1.5} />
      <path d={`M${px(evaluation.cg.x) - 7.4} ${py(evaluation.cg.y)}H${px(evaluation.cg.x) + 7.4}M${px(evaluation.cg.x)} ${py(evaluation.cg.y) - 7.4}V${py(evaluation.cg.y) + 7.4}`} stroke="#c08a3e" strokeWidth={1.2} />
    </g>}
    {reactionCenter && <path d={`M${px(reactionCenter.x)} ${py(reactionCenter.y) - 5}L${px(reactionCenter.x) + 5} ${py(reactionCenter.y)}L${px(reactionCenter.x)} ${py(reactionCenter.y) + 5}L${px(reactionCenter.x) - 5} ${py(reactionCenter.y)}Z`} fill="none" stroke="#3f6b54" strokeWidth={1.5} />}
    {(Object.keys(spec.edges) as FrameEdge[]).map((edge) => {
      const at = edgeLabelAt(edge);
      return <text key={edge} x={at.x} y={at.y} textAnchor="middle" fontSize={8} fill="#8a8d84">{EDGE_SHORT[edge]}</text>;
    })}
    <text x={MARGIN + W} y={MARGIN + H + 14} textAnchor="end" fontSize={7.5} fill="#a0a198">{PANEL_W_CM}×{PANEL_H_CM}cm</text>
  </svg>;
}
