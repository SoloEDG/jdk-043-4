import type { Shard } from './types';

export const GRID_SIZE = 4;
export function shardCenter(shard: Shard) { return { x: shard.x + .5, y: shard.y + .5 }; }
export function distance(a: Shard, b: Shard) {
  const ac = shardCenter(a), bc = shardCenter(b);
  return Math.hypot(ac.x - bc.x, ac.y - bc.y);
}
export function isAdjacent(a: Shard, b: Shard) { return distance(a, b) <= 1.5; }
export function clampGrid(value: number) { return Math.max(0, Math.min(GRID_SIZE - 1, value)); }

/** 拼片轮廓（100×100 单元坐标），渲染与挂装校核共用同一份几何，避免面积口径分叉。 */
export const SHAPE_POLYGONS: Record<Shard['shape'], [number, number][]> = {
  triangle: [[50, 6], [94, 92], [6, 92]],
  diamond: [[50, 3], [97, 50], [50, 97], [3, 50]],
  square: [[8, 8], [92, 8], [92, 92], [8, 92]],
};
