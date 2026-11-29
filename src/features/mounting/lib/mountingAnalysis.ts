import type { AtelierDocument, FrameEdge, HangingEar, MountingPlan, MountingSpec } from '@/shared/types';
import { PANEL_H_CM, PANEL_W_CM, panelWeight } from './panelWeight';

export const EDGE_LENGTH_CM: Record<FrameEdge, number> = { top: PANEL_W_CM, bottom: PANEL_W_CM, left: PANEL_H_CM, right: PANEL_H_CM };
export const EDGE_ORDER: FrameEdge[] = ['top', 'bottom', 'left', 'right'];
export const GRAVITY = 9.81;
/** 支点全在同一高度时的最小倾覆力臂，防止力臂趋零算出无穷拉拔。 */
export const MIN_LEVER_ARM_M = 0.3;
/** 反力中心相对重心的允许偏移（占对应边长比例），超出提示偏心扭矩偏大。 */
export const ECCENTRICITY_LIMIT_PCT = 8;

export type SupportEval = {
  earId: string;
  edge: FrameEdge;
  position: number;
  x: number;
  y: number;
  tributaryKg: number;
  tributaryPieces: number;
  interval: [number, number];
  shearN: number;
  tensionN: number;
  shearUtil: number | null;
  tensionUtil: number | null;
  ok: boolean;
};
export type MountingSuggestion = { id: string; edge: FrameEdge; position: number; reason: string };
export type MountingEvaluation = {
  status: 'incomplete' | 'fail' | 'pass';
  missing: string[];
  totalKg: number;
  totalN: number;
  glassKg: number;
  leadKg: number;
  cg: { x: number; y: number } | null;
  supports: SupportEval[];
  overLimit: SupportEval[];
  leverArmM: number;
  eccentricity: { exPct: number; eyPct: number; torqueNcm: number; over: boolean } | null;
  suggestions: MountingSuggestion[];
};
export type MountingOverview =
  | { state: 'unchecked'; plan: null }
  | { state: 'installed'; plan: MountingPlan }
  | { state: 'stale'; plan: MountingPlan };

export function earToXY(ear: HangingEar) {
  switch (ear.edge) {
    case 'top': return { x: ear.position, y: 0 };
    case 'bottom': return { x: ear.position, y: PANEL_H_CM };
    case 'left': return { x: 0, y: ear.position };
    case 'right': return { x: PANEL_W_CM, y: ear.position };
  }
}

/** 挂耳可用 ⇔ 所在框边承力且位置落在该边安装区内。 */
export function isEarValid(spec: MountingSpec, ear: HangingEar) {
  return spec.edges[ear.edge].loadBearing
    && spec.zones.some((zone) => zone.edge === ear.edge && ear.position >= zone.start && ear.position <= zone.end);
}

export function invalidEarReason(spec: MountingSpec, ear: HangingEar): string | null {
  if (!spec.edges[ear.edge].loadBearing) return '所在框边未承力';
  if (!spec.zones.some((zone) => zone.edge === ear.edge && ear.position >= zone.start && ear.position <= zone.end)) return '不在框体安装区内';
  return null;
}

export function validEarIds(spec: MountingSpec) {
  return spec.ears.filter((ear) => isEarValid(spec, ear)).map((ear) => ear.id);
}

/**
 * 校核指纹：拼片、铅条、玻璃厚度与全部挂装参数的签名。
 * 任一变化都会使已确认方案失效，旧校核不得继续标为有效。
 */
export function mountingFingerprint(document: AtelierDocument) {
  const signature = {
    shards: document.shards.map((s) => [s.id, s.stockId, s.x, s.y, s.rotation, s.shape]).sort(),
    leads: document.leads.map((l) => [l.id, l.a, l.b, l.style]).sort(),
    glass: document.glass.map((g) => [g.id, typeof g.thicknessMm === 'number' ? g.thicknessMm : null]).sort(),
    spec: document.mounting.spec,
  };
  return JSON.stringify(signature);
}

/** 在指定边的安装区内寻找离 target 最近的可用位置（留出端部余量）。 */
function snapIntoZone(spec: MountingSpec, edge: FrameEdge, target: number) {
  if (!spec.edges[edge].loadBearing) return null;
  const zones = spec.zones.filter((zone) => zone.edge === edge);
  let best: { position: number; distance: number } | null = null;
  for (const zone of zones) {
    const margin = Math.min(5, (zone.end - zone.start) / 2);
    const position = Math.min(zone.end - margin, Math.max(zone.start + margin, target));
    const distance = Math.abs(position - target);
    if (!best || distance < best.distance) best = { position, distance };
  }
  return best ? Math.round(best.position * 10) / 10 : null;
}

/**
 * 挂装校核。
 * 荷载分配采用最近支点归属法：每个玻璃/铅条荷载点只归入最近的实有安装区支点，
 * 既不按支点数平均（保留偏心布局造成的反力差与扭矩），也不经总重心跨边分配
 * （未承力框边上没有有效支点，荷载不会跨边传到挂耳）。
 */
export function evaluateMounting(document: AtelierDocument, supportIds?: string[]): MountingEvaluation {
  const spec = document.mounting.spec;
  const weight = panelWeight(document);
  const totalN = weight.totalKg * GRAVITY;

  // 数据缺失一律不得猜测通过
  const missing: string[] = [];
  if (!weight.points.length) missing.push('窗面玻璃');
  if (!spec.wall) missing.push('墙体类型');
  if (!(spec.anchorShearN != null && spec.anchorShearN > 0)) missing.push('锚栓抗剪上限（方向一）');
  if (!(spec.anchorTensionN != null && spec.anchorTensionN > 0)) missing.push('锚栓抗拉上限（方向二）');
  if (!Object.values(spec.edges).some((edge) => edge.loadBearing)) missing.push('承力框边');
  if (!spec.zones.length) missing.push('框体安装区');

  const chosenIds = supportIds ?? document.mounting.draftSupportIds;
  const chosen = spec.ears.filter((ear) => chosenIds.includes(ear.id) && isEarValid(spec, ear));
  if (!chosen.length) missing.push('有效挂耳支点');

  // 最近支点归属
  const buckets = new Map<string, typeof weight.points>(chosen.map((ear) => [ear.id, []]));
  for (const point of weight.points) {
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const ear of chosen) {
      const at = earToXY(ear);
      const dist = (at.x - point.x) ** 2 + (at.y - point.y) ** 2;
      if (dist < bestDist) { bestDist = dist; bestId = ear.id; }
    }
    if (bestId) buckets.get(bestId)!.push(point);
  }

  // 同边相邻支点中点划分覆盖区间（用于定位超限片区）
  const intervals = new Map<string, [number, number]>();
  const edgesInUse = [...new Set(chosen.map((ear) => ear.edge))];
  for (const edge of edgesInUse) {
    const sorted = chosen.filter((ear) => ear.edge === edge).sort((a, b) => a.position - b.position);
    sorted.forEach((ear, index) => {
      const low = index === 0 ? 0 : (sorted[index - 1].position + ear.position) / 2;
      const high = index === sorted.length - 1 ? EDGE_LENGTH_CM[edge] : (ear.position + sorted[index + 1].position) / 2;
      intervals.set(ear.id, [low, high]);
    });
  }

  // 方向二：挑出倾覆力矩由上下支点排构成的力偶抵抗，上方支点按分担剪力比例受拉
  const ys = chosen.map((ear) => earToXY(ear).y);
  const leverArmM = chosen.length ? Math.max(MIN_LEVER_ARM_M, (Math.max(...ys) - Math.min(...ys)) / 100) : MIN_LEVER_ARM_M;
  const cgY = weight.cg?.y ?? PANEL_H_CM / 2;
  let topSide = chosen.filter((ear) => earToXY(ear).y <= cgY);
  if (!topSide.length) topSide = [...chosen];
  const shearOf = new Map(chosen.map((ear) => {
    const kg = (buckets.get(ear.id) ?? []).reduce((sum, p) => sum + p.weightKg, 0);
    return [ear.id, kg * GRAVITY] as const;
  }));
  const topShearN = topSide.reduce((sum, ear) => sum + (shearOf.get(ear.id) ?? 0), 0);
  const overturnMomentNm = totalN * (spec.standoffMm / 1000);

  const supports: SupportEval[] = chosen.map((ear) => {
    const at = earToXY(ear);
    const bucket = buckets.get(ear.id) ?? [];
    const shearN = shearOf.get(ear.id) ?? 0;
    const isTopSide = topSide.some((item) => item.id === ear.id);
    const overturnN = isTopSide && topShearN > 0 ? (overturnMomentNm / leverArmM) * (shearN / topShearN) : 0;
    const tensionN = overturnN + spec.suctionCoeff * shearN;
    const shearUtil = spec.anchorShearN != null && spec.anchorShearN > 0 ? shearN / spec.anchorShearN : null;
    const tensionUtil = spec.anchorTensionN != null && spec.anchorTensionN > 0 ? tensionN / spec.anchorTensionN : null;
    return {
      earId: ear.id,
      edge: ear.edge,
      position: ear.position,
      x: at.x,
      y: at.y,
      tributaryKg: bucket.reduce((sum, p) => sum + p.weightKg, 0),
      tributaryPieces: bucket.filter((p) => p.kind === 'glass').length,
      interval: intervals.get(ear.id) ?? [ear.position, ear.position],
      shearN,
      tensionN,
      shearUtil,
      tensionUtil,
      ok: (shearUtil == null || shearUtil <= 1) && (tensionUtil == null || tensionUtil <= 1),
    };
  }).sort((a, b) => EDGE_ORDER.indexOf(a.edge) - EDGE_ORDER.indexOf(b.edge) || a.position - b.position);

  const overLimit = supports.filter((support) => !support.ok);

  // 偏心扭矩：反力中心与窗面重心的偏差
  let eccentricity: MountingEvaluation['eccentricity'] = null;
  if (weight.cg && totalN > 0 && supports.length) {
    const rx = supports.reduce((sum, s) => sum + s.x * s.shearN, 0) / totalN;
    const ry = supports.reduce((sum, s) => sum + s.y * s.shearN, 0) / totalN;
    const exPct = ((rx - weight.cg.x) / PANEL_W_CM) * 100;
    const eyPct = ((ry - weight.cg.y) / PANEL_H_CM) * 100;
    const torqueNcm = totalN * Math.hypot(rx - weight.cg.x, ry - weight.cg.y);
    eccentricity = { exPct, eyPct, torqueNcm, over: Math.abs(exPct) > ECCENTRICITY_LIMIT_PCT || Math.abs(eyPct) > ECCENTRICITY_LIMIT_PCT };
  }

  // 应加支点的边段建议
  const suggestions: MountingSuggestion[] = [];
  const pushSuggestion = (edge: FrameEdge, position: number, reason: string) => {
    const rounded = Math.round(position * 10) / 10;
    if (spec.ears.some((ear) => ear.edge === edge && Math.abs(ear.position - rounded) < 8)) return;
    if (suggestions.some((item) => item.edge === edge && Math.abs(item.position - rounded) < 15)) return;
    suggestions.push({ id: `sg-${edge}-${Math.round(rounded)}`, edge, position: rounded, reason });
  };
  for (const support of overLimit) {
    const mid = (support.interval[0] + support.interval[1]) / 2;
    const position = snapIntoZone(spec, support.edge, mid);
    if (position != null) pushSuggestion(support.edge, position, `该支点覆盖区间 ${Math.round(support.interval[0])}–${Math.round(support.interval[1])}cm 超限，区间内增设支点分担`);
  }
  if (supports.length && leverArmM < 0.6 && supports.some((s) => (s.tensionUtil ?? 0) > 0.7)) {
    const meanY = supports.reduce((sum, s) => sum + s.y, 0) / supports.length;
    const edge: FrameEdge = meanY < PANEL_H_CM / 2 ? 'bottom' : 'top';
    const position = snapIntoZone(spec, edge, weight.cg?.x ?? PANEL_W_CM / 2);
    if (position != null) pushSuggestion(edge, position, `倾覆力臂仅 ${leverArmM.toFixed(2)}m，在对侧边段加支点降低拉拔力`);
  }
  if (eccentricity?.over && weight.cg) {
    const xEdge: FrameEdge = eccentricity.exPct > 0 ? 'left' : 'right';
    const yEdge: FrameEdge = eccentricity.eyPct > 0 ? 'top' : 'bottom';
    const candidates: { edge: FrameEdge; target: number }[] = Math.abs(eccentricity.exPct) >= Math.abs(eccentricity.eyPct)
      ? [{ edge: xEdge, target: weight.cg.y }, { edge: yEdge, target: weight.cg.x }]
      : [{ edge: yEdge, target: weight.cg.x }, { edge: xEdge, target: weight.cg.y }];
    for (const candidate of candidates) {
      const position = snapIntoZone(spec, candidate.edge, candidate.target);
      if (position != null) {
        pushSuggestion(candidate.edge, position, '重心偏离反力中心，加支点收拢偏心扭矩');
        break;
      }
    }
  }

  const status = missing.length ? 'incomplete' : overLimit.length ? 'fail' : 'pass';
  return { status, missing, totalKg: weight.totalKg, totalN, glassKg: weight.glassKg, leadKg: weight.leadKg, cg: weight.cg, supports, overLimit, leverArmM, eccentricity, suggestions };
}

/**
 * 推荐可安装方案：在全部有效挂耳可通过的前提下贪心删减，
 * 得到局部载荷均不超限的最少可见支点组合（至少 2 点，避免单点悬摆）；
 * 偏心扭矩作为提示与加支点建议输出，不并入硬门槛。无法满足时返回 null。
 */
export function recommendSupportPlan(document: AtelierDocument): string[] | null {
  const all = validEarIds(document.mounting.spec);
  if (all.length < 2) return null;
  if (evaluateMounting(document, all).status !== 'pass') return null;
  let current = [...all];
  let improved = true;
  while (improved && current.length > 2) {
    improved = false;
    const evaluation = evaluateMounting(document, current);
    const lightestFirst = [...evaluation.supports].sort((a, b) => a.shearN - b.shearN).map((s) => s.earId);
    for (const id of lightestFirst) {
      const trial = current.filter((item) => item !== id);
      if (trial.length >= 2 && evaluateMounting(document, trial).status === 'pass') {
        current = trial;
        improved = true;
        break;
      }
    }
  }
  return current;
}

export function mountingOverview(document: AtelierDocument): MountingOverview {
  const plan = document.mounting.plan;
  if (!plan) return { state: 'unchecked', plan: null };
  return plan.fingerprint === mountingFingerprint(document) ? { state: 'installed', plan } : { state: 'stale', plan };
}
