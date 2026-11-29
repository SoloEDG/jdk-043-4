import type { AtelierDocument } from './types';

export const initialDocument: AtelierDocument = {
  title: '晨祷之窗',
  glass: [
    { id: 'g1', name: '海湾蓝', color: '#2971a3', texture: 'cathedral', transmission: .78, remaining: 8, size: 'medium', thicknessMm: 4 },
    { id: 'g2', name: '蜂蜜金', color: '#e3a947', texture: 'ripple', transmission: .7, remaining: 6, size: 'small', thicknessMm: 3 },
    { id: 'g3', name: '苔藓绿', color: '#4c8065', texture: 'granite', transmission: .58, remaining: 6, size: 'medium', thicknessMm: 4 },
    { id: 'g4', name: '石榴红', color: '#b94b4c', texture: 'cathedral', transmission: .66, remaining: 5, size: 'large', thicknessMm: 5 },
    { id: 'g5', name: '雾白', color: '#e6dfcf', texture: 'ripple', transmission: .9, remaining: 7, size: 'small', thicknessMm: 3 },
  ],
  shards: [
    { id: 's1', stockId: 'g1', x: 1, y: 0, rotation: 0, shape: 'triangle' },
    { id: 's2', stockId: 'g2', x: 2, y: 0, rotation: 0, shape: 'triangle' },
    { id: 's3', stockId: 'g3', x: 0, y: 1, rotation: 0, shape: 'diamond' },
    { id: 's4', stockId: 'g4', x: 1, y: 1, rotation: 0, shape: 'square' },
    { id: 's5', stockId: 'g5', x: 2, y: 1, rotation: 0, shape: 'diamond' },
    { id: 's6', stockId: 'g1', x: 1, y: 2, rotation: 180, shape: 'triangle' },
  ],
  leads: [
    { id: 'l1', a: 's1', b: 's2', style: 'H came' },
    { id: 'l2', a: 's3', b: 's4', style: 'foil' },
    { id: 'l3', a: 's4', b: 's5', style: 'H came' },
  ],
  light: { azimuth: 228, elevation: 34, intensity: .82, room: 'chapel' },
  observations: [],
  mounting: {
    spec: {
      wall: '',
      edges: {
        top: { loadBearing: true },
        bottom: { loadBearing: true },
        left: { loadBearing: true },
        right: { loadBearing: true },
      },
      zones: [
        { id: 'z-top', edge: 'top', start: 15, end: 105 },
        { id: 'z-bottom', edge: 'bottom', start: 15, end: 105 },
        { id: 'z-left', edge: 'left', start: 20, end: 140 },
        { id: 'z-right', edge: 'right', start: 20, end: 140 },
      ],
      ears: [
        { id: 'e-t1', edge: 'top', position: 30 },
        { id: 'e-t2', edge: 'top', position: 90 },
        { id: 'e-b1', edge: 'bottom', position: 30 },
        { id: 'e-b2', edge: 'bottom', position: 90 },
        { id: 'e-l1', edge: 'left', position: 80 },
        { id: 'e-r1', edge: 'right', position: 80 },
      ],
      anchorShearN: null,
      anchorTensionN: null,
      standoffMm: 40,
      suctionCoeff: 0.15,
    },
    draftSupportIds: ['e-t1', 'e-t2', 'e-b1', 'e-b2', 'e-l1', 'e-r1'],
    plan: null,
  },
  activeModule: 'layout',
  selectedShard: null,
};
