import type { AtelierDocument, Shard } from '@/shared/types';
import { SHAPE_POLYGONS } from '@/shared/geometry';
import { DEFAULT_THICKNESS_MM, GLASS_DENSITY_KG_M3, LEAD_LINEAR_KG_PER_M } from '@/shared/materials';

/** 窗洞 120×160cm，4×4 网格，每格 30×40cm。 */
export const CELL_W_CM = 30;
export const CELL_H_CM = 40;
export const PANEL_W_CM = CELL_W_CM * 4;
export const PANEL_H_CM = CELL_H_CM * 4;
/** 斜角相邻的接缝只是点焊节点，按固定余量计重。 */
export const DIAGONAL_NODE_CM = 5;

export type LoadPoint = { id: string; kind: 'glass' | 'lead'; label: string; x: number; y: number; weightKg: number };

function polygonArea(points: [number, number][]) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    sum += x0 * y1 - x1 * y0;
  }
  return Math.abs(sum) / 2;
}

function polygonCentroid(points: [number, number][]): [number, number] {
  let area = 0, cx = 0, cy = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  area /= 2;
  if (Math.abs(area) < 1e-9) {
    const avg = points.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
    return [avg[0] / points.length, avg[1] / points.length];
  }
  return [cx / (6 * area), cy / (6 * area)];
}

/** 拼片真实轮廓面积占所在格的比例。 */
export function shardAreaFraction(shape: Shard['shape']) {
  return polygonArea(SHAPE_POLYGONS[shape]) / 10000;
}

/** 拼片（含旋转）形心在面板中的位置，单位 cm，原点为面板左上角，y 向下。 */
export function shardCentroidCm(shard: Shard) {
  const rad = (shard.rotation * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const rotated = SHAPE_POLYGONS[shard.shape].map(([px, py]): [number, number] => {
    const dx = px - 50, dy = py - 50;
    return [50 + dx * cos - dy * sin, 50 + dx * sin + dy * cos];
  });
  const [cx, cy] = polygonCentroid(rotated);
  return { x: shard.x * CELL_W_CM + (cx / 100) * CELL_W_CM, y: shard.y * CELL_H_CM + (cy / 100) * CELL_H_CM };
}

export function stockThicknessMm(document: AtelierDocument, stockId: string) {
  const stock = document.glass.find((item) => item.id === stockId);
  if (!stock) return DEFAULT_THICKNESS_MM.medium;
  return typeof stock.thicknessMm === 'number' && stock.thicknessMm > 0 ? stock.thicknessMm : DEFAULT_THICKNESS_MM[stock.size];
}

export function shardWeightKg(shard: Shard, thicknessMm: number) {
  const areaM2 = shardAreaFraction(shard.shape) * (CELL_W_CM / 100) * (CELL_H_CM / 100);
  return areaM2 * (thicknessMm / 1000) * GLASS_DENSITY_KG_M3;
}

/** 铅条接缝长度：正交相邻取共享边长，斜角相邻按点焊节点余量。 */
export function leadJointLengthCm(a: Shard, b: Shard) {
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  if (dx + dy === 1) return dx === 1 ? CELL_H_CM : CELL_W_CM;
  return DIAGONAL_NODE_CM;
}

/** 将窗面折算为离散荷载点：每片玻璃一个点（形心），每段铅条一个点（接缝中点）。 */
export function panelLoadPoints(document: AtelierDocument): LoadPoint[] {
  const points: LoadPoint[] = [];
  for (const shard of document.shards) {
    const stock = document.glass.find((item) => item.id === shard.stockId);
    const centroid = shardCentroidCm(shard);
    points.push({
      id: shard.id,
      kind: 'glass',
      label: stock?.name ?? '玻璃',
      x: centroid.x,
      y: centroid.y,
      weightKg: shardWeightKg(shard, stockThicknessMm(document, shard.stockId)),
    });
  }
  const byId = new Map(document.shards.map((shard) => [shard.id, shard]));
  for (const lead of document.leads) {
    const a = byId.get(lead.a), b = byId.get(lead.b);
    if (!a || !b) continue;
    const ca = shardCentroidCm(a), cb = shardCentroidCm(b);
    points.push({
      id: lead.id,
      kind: 'lead',
      label: '铅条接缝',
      x: (ca.x + cb.x) / 2,
      y: (ca.y + cb.y) / 2,
      weightKg: (leadJointLengthCm(a, b) / 100) * LEAD_LINEAR_KG_PER_M[lead.style],
    });
  }
  return points;
}

export function panelWeight(document: AtelierDocument) {
  const points = panelLoadPoints(document);
  const glassKg = points.filter((p) => p.kind === 'glass').reduce((sum, p) => sum + p.weightKg, 0);
  const leadKg = points.filter((p) => p.kind === 'lead').reduce((sum, p) => sum + p.weightKg, 0);
  const totalKg = glassKg + leadKg;
  const cg = totalKg > 0
    ? { x: points.reduce((sum, p) => sum + p.x * p.weightKg, 0) / totalKg, y: points.reduce((sum, p) => sum + p.y * p.weightKg, 0) / totalKg }
    : null;
  return { points, glassKg, leadKg, totalKg, cg };
}
