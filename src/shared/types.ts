export type ModuleKey = 'glass' | 'layout' | 'leads' | 'light' | 'showcase' | 'mounting';
export type Texture = 'cathedral' | 'ripple' | 'granite';
export type GlassStock = { id: string; name: string; color: string; texture: Texture; transmission: number; remaining: number; size: 'small' | 'medium' | 'large'; thicknessMm: number };
export type Shard = { id: string; stockId: string; x: number; y: number; rotation: number; shape: 'triangle' | 'diamond' | 'square'; };
export type LeadJoint = { id: string; a: string; b: string; style: 'H came' | 'foil'; };
export type LightState = { azimuth: number; elevation: number; intensity: number; room: 'chapel' | 'studio' | 'atrium' };
export type Observation = {
  id: string;
  name: string;
  createdAt: string;
  light: LightState;
  shardIds: string[];
  glass?: GlassStock[];
  shards?: Shard[];
  leads?: LeadJoint[];
};
export type FrameEdge = 'top' | 'bottom' | 'left' | 'right';
export type WallType = 'concrete' | 'brick' | 'timber';
export type MountZone = { id: string; edge: FrameEdge; start: number; end: number };
export type HangingEar = { id: string; edge: FrameEdge; position: number };
export type MountingSpec = {
  wall: WallType | '';
  edges: Record<FrameEdge, { loadBearing: boolean }>;
  zones: MountZone[];
  ears: HangingEar[];
  anchorShearN: number | null;
  anchorTensionN: number | null;
  standoffMm: number;
  suctionCoeff: number;
};
export type MountingPlan = { supportIds: string[]; fingerprint: string; confirmedAt: string; totalKg: number };
export type MountingState = { spec: MountingSpec; draftSupportIds: string[]; plan: MountingPlan | null };
export type AtelierDocument = { title: string; glass: GlassStock[]; shards: Shard[]; leads: LeadJoint[]; light: LightState; observations: Observation[]; mounting: MountingState; activeModule: ModuleKey; selectedShard: string | null; };
export type MountingSpecPatch = Partial<Pick<MountingSpec, 'wall' | 'anchorShearN' | 'anchorTensionN' | 'standoffMm' | 'suctionCoeff'>>;
export type AtelierAction =
  | { type: 'select-module'; module: ModuleKey }
  | { type: 'place-shard'; stockId: string }
  | { type: 'move-shard'; shardId: string; x: number; y: number }
  | { type: 'rotate-shard'; shardId: string }
  | { type: 'select-shard'; shardId: string | null }
  | { type: 'connect-nearest' }
  | { type: 'toggle-lead-style'; leadId: string }
  | { type: 'set-light'; patch: Partial<LightState> }
  | { type: 'save-observation'; name: string }
  | { type: 'restore-observation'; observationId: string }
  | { type: 'rename-work'; title: string }
  | { type: 'set-mounting-spec'; patch: MountingSpecPatch }
  | { type: 'toggle-edge-bearing'; edge: FrameEdge }
  | { type: 'set-edge-zones'; edge: FrameEdge; zones: { start: number; end: number }[] }
  | { type: 'set-edge-ears'; edge: FrameEdge; positions: number[] }
  | { type: 'toggle-draft-support'; earId: string }
  | { type: 'apply-support-plan'; earIds: string[] }
  | { type: 'add-mounting-ear'; edge: FrameEdge; position: number }
  | { type: 'confirm-mounting-plan' };
