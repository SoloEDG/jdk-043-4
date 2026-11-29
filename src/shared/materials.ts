import type { GlassStock, LeadJoint } from './types';

/** 玻璃密度（浮法玻璃典型值），用于面积×厚度折算重量。 */
export const GLASS_DENSITY_KG_M3 = 2500;
/** 铅条网络线密度：H 型铅条与铜箔焊接。 */
export const LEAD_LINEAR_KG_PER_M: Record<LeadJoint['style'], number> = { 'H came': 0.32, foil: 0.06 };
/** 旧档案缺少厚度记录时的规格默认厚度，仅用于迁移补全，不作校核通过依据。 */
export const DEFAULT_THICKNESS_MM: Record<GlassStock['size'], number> = { small: 3, medium: 4, large: 5 };
