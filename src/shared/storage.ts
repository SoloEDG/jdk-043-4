import type { AtelierDocument } from './types';
import { initialDocument } from './initialDocument';
import { DEFAULT_THICKNESS_MM } from './materials';

const KEY = 'cxh003-glass-atelier';

/** 迁移旧档案：补齐玻璃厚度与挂装状态，缺失数据只补结构、不虚构承载数值。 */
function normalizeDocument(document: AtelierDocument): AtelierDocument {
  const glass = Array.isArray(document.glass)
    ? document.glass.map((item) => ({
        ...item,
        thicknessMm: typeof item.thicknessMm === 'number' && item.thicknessMm > 0 ? item.thicknessMm : DEFAULT_THICKNESS_MM[item.size] ?? 4,
      }))
    : document.glass;
  const mounting = document.mounting?.spec
    ? {
        spec: {
          ...initialDocument.mounting.spec,
          ...document.mounting.spec,
          edges: { ...initialDocument.mounting.spec.edges, ...document.mounting.spec.edges },
        },
        draftSupportIds: Array.isArray(document.mounting.draftSupportIds) ? document.mounting.draftSupportIds : [],
        plan: document.mounting.plan ?? null,
      }
    : structuredClone(initialDocument.mounting);
  return { ...document, glass, mounting };
}

export function readDocument(fallback: AtelierDocument): AtelierDocument {
  try {
    const value = localStorage.getItem(KEY);
    if (!value) return fallback;
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed === 'object' && parsed !== null && 'glass' in parsed && 'shards' in parsed) return normalizeDocument(parsed as AtelierDocument);
  } catch { /* Invalid local data is ignored and replaced by the starter work. */ }
  return fallback;
}
export function writeDocument(document: AtelierDocument) {
  try { localStorage.setItem(KEY, JSON.stringify(document)); } catch { /* Browser storage may be unavailable. */ }
}
