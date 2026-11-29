import type { AtelierDocument, FrameEdge, MountingSpec, MountingSpecPatch } from '@/shared/types';
import { EDGE_LENGTH_CM, evaluateMounting, isEarValid, mountingFingerprint, validEarIds } from '../lib/mountingAnalysis';

function withSpec(document: AtelierDocument, spec: MountingSpec): AtelierDocument {
  return { ...document, mounting: { ...document.mounting, spec } };
}

/** 草稿支点只保留当前有效的挂耳（承力边 + 安装区内）。 */
function pruneDraft(document: AtelierDocument): AtelierDocument {
  const valid = new Set(validEarIds(document.mounting.spec));
  const draft = document.mounting.draftSupportIds.filter((id) => valid.has(id));
  return draft.length === document.mounting.draftSupportIds.length
    ? document
    : { ...document, mounting: { ...document.mounting, draftSupportIds: draft } };
}

export function updateMountingSpec(document: AtelierDocument, patch: MountingSpecPatch): AtelierDocument {
  return withSpec(document, { ...document.mounting.spec, ...patch });
}

export function toggleEdgeBearing(document: AtelierDocument, edge: FrameEdge): AtelierDocument {
  const spec = document.mounting.spec;
  return pruneDraft(withSpec(document, { ...spec, edges: { ...spec.edges, [edge]: { loadBearing: !spec.edges[edge].loadBearing } } }));
}

export function setEdgeZones(document: AtelierDocument, edge: FrameEdge, zones: { start: number; end: number }[]): AtelierDocument {
  const spec = document.mounting.spec;
  const length = EDGE_LENGTH_CM[edge];
  const cleaned = zones
    .map((zone) => ({ start: Math.min(zone.start, zone.end), end: Math.max(zone.start, zone.end) }))
    .map((zone) => ({ start: Math.max(0, Math.min(length, zone.start)), end: Math.max(0, Math.min(length, zone.end)) }))
    .filter((zone) => zone.end - zone.start >= 5)
    .sort((a, b) => a.start - b.start)
    .map((zone, index) => ({ id: `z-${edge}-${index}-${Date.now()}`, edge, ...zone }));
  return pruneDraft(withSpec(document, { ...spec, zones: [...spec.zones.filter((zone) => zone.edge !== edge), ...cleaned] }));
}

export function setEdgeEars(document: AtelierDocument, edge: FrameEdge, positions: number[]): AtelierDocument {
  const spec = document.mounting.spec;
  const length = EDGE_LENGTH_CM[edge];
  const cleaned = [...new Set(positions.map((p) => Math.round(p * 10) / 10).filter((p) => Number.isFinite(p) && p >= 0 && p <= length))].sort((a, b) => a - b);
  const keptEars = spec.ears.filter((ear) => ear.edge !== edge);
  const addedEars = cleaned.map((position, index) => ({ id: `e-${edge}-${index}-${Date.now()}`, edge, position }));
  const nextSpec = { ...spec, ears: [...keptEars, ...addedEars] };
  const keptDraft = document.mounting.draftSupportIds.filter((id) => keptEars.some((ear) => ear.id === id));
  const addedDraft = addedEars.filter((ear) => isEarValid(nextSpec, ear)).map((ear) => ear.id);
  return { ...document, mounting: { ...document.mounting, spec: nextSpec, draftSupportIds: [...keptDraft, ...addedDraft] } };
}

export function toggleDraftSupport(document: AtelierDocument, earId: string): AtelierDocument {
  const spec = document.mounting.spec;
  const ear = spec.ears.find((item) => item.id === earId);
  if (!ear || !isEarValid(spec, ear)) return document;
  const draft = document.mounting.draftSupportIds;
  const next = draft.includes(earId) ? draft.filter((id) => id !== earId) : [...draft, earId];
  return { ...document, mounting: { ...document.mounting, draftSupportIds: next } };
}

export function applySupportPlan(document: AtelierDocument, earIds: string[]): AtelierDocument {
  const valid = new Set(validEarIds(document.mounting.spec));
  return { ...document, mounting: { ...document.mounting, draftSupportIds: earIds.filter((id) => valid.has(id)) } };
}

/** 新增挂耳：只能落在承力框边的实有安装区内。 */
export function addMountingEar(document: AtelierDocument, edge: FrameEdge, position: number): AtelierDocument {
  const spec = document.mounting.spec;
  if (!spec.edges[edge].loadBearing) return document;
  const rounded = Math.round(position * 10) / 10;
  const inZone = spec.zones.some((zone) => zone.edge === edge && rounded >= zone.start && rounded <= zone.end);
  if (!inZone) return document;
  if (spec.ears.some((ear) => ear.edge === edge && Math.abs(ear.position - rounded) < 1)) return document;
  const ear = { id: `e-${edge}-${Date.now()}`, edge, position: rounded };
  return {
    ...document,
    mounting: { ...document.mounting, spec: { ...spec, ears: [...spec.ears, ear] }, draftSupportIds: [...document.mounting.draftSupportIds, ear.id] },
  };
}

/** 确认方案：仅在当前校核通过时落档；数据缺失或超限一律不得确认。 */
export function confirmMountingPlan(document: AtelierDocument): AtelierDocument {
  const evaluation = evaluateMounting(document);
  if (evaluation.status !== 'pass') return document;
  const plan = {
    supportIds: [...document.mounting.draftSupportIds],
    fingerprint: mountingFingerprint(document),
    confirmedAt: new Date().toISOString(),
    totalKg: evaluation.totalKg,
  };
  return { ...document, mounting: { ...document.mounting, plan } };
}
