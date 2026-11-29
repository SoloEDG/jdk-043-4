import { useState } from 'react';
import { Anchor, CircleAlert, Crosshair, ListChecks, Plus, Ruler, ShieldCheck, TriangleAlert, Weight, Wrench } from 'lucide-react';
import type { AtelierDocument, FrameEdge, MountingSpec, MountingSpecPatch } from '@/shared/types';
import { GLASS_DENSITY_KG_M3, LEAD_LINEAR_KG_PER_M } from '@/shared/materials';
import { EDGE_LENGTH_CM, EDGE_ORDER, evaluateMounting, invalidEarReason, mountingOverview, recommendSupportPlan } from '../lib/mountingAnalysis';
import { PANEL_H_CM, PANEL_W_CM } from '../lib/panelWeight';
import { MountingDiagram } from './MountingDiagram';

const EDGE_LABEL: Record<FrameEdge, string> = { top: '顶边', bottom: '底边', left: '左边', right: '右边' };
const WALL_OPTIONS: { value: MountingSpec['wall']; label: string }[] = [
  { value: '', label: '未录入' },
  { value: 'concrete', label: '混凝土墙' },
  { value: 'brick', label: '砖砌体墙' },
  { value: 'timber', label: '木龙骨墙' },
];

type MountingPanelProps = {
  document: AtelierDocument;
  onSpecPatch: (patch: MountingSpecPatch) => void;
  onToggleEdge: (edge: FrameEdge) => void;
  onSetZones: (edge: FrameEdge, zones: { start: number; end: number }[]) => void;
  onSetEars: (edge: FrameEdge, positions: number[]) => void;
  onToggleSupport: (earId: string) => void;
  onApplyPlan: (earIds: string[]) => void;
  onAddEar: (edge: FrameEdge, position: number) => void;
  onConfirm: () => void;
};

function parseZoneText(text: string) {
  const zones: { start: number; end: number }[] = [];
  const trimmed = text.trim();
  if (!trimmed) return { zones, ok: true };
  for (const part of trimmed.split(/[,，;；]/)) {
    const match = part.trim().match(/^(\d+(?:\.\d+)?)\s*[-–~—]\s*(\d+(?:\.\d+)?)$/);
    if (!match) return { zones, ok: false };
    zones.push({ start: Number(match[1]), end: Number(match[2]) });
  }
  return { zones, ok: true };
}

function parsePositionText(text: string) {
  const positions: number[] = [];
  const trimmed = text.trim();
  if (!trimmed) return { positions, ok: true };
  for (const part of trimmed.split(/[,，;；\s]+/)) {
    if (!part.trim()) continue;
    const value = Number(part);
    if (!Number.isFinite(value)) return { positions, ok: false };
    positions.push(value);
  }
  return { positions, ok: true };
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));
const formatUtil = (util: number | null) => (util == null ? '—' : `${Math.round(util * 100)}%`);
const formatDate = (iso: string) => new Intl.DateTimeFormat('zh-CN', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export function MountingPanel({ document, onSpecPatch, onToggleEdge, onSetZones, onSetEars, onToggleSupport, onApplyPlan, onAddEar, onConfirm }: MountingPanelProps) {
  const spec = document.mounting.spec;
  const evaluation = evaluateMounting(document);
  const overview = mountingOverview(document);
  const recommended = recommendSupportPlan(document);
  const [errors, setErrors] = useState<Record<string, boolean>>({});

  const invalidEars = spec.ears.filter((ear) => invalidEarReason(spec, ear) != null);
  const validEars = spec.ears
    .filter((ear) => invalidEarReason(spec, ear) == null)
    .sort((a, b) => EDGE_ORDER.indexOf(a.edge) - EDGE_ORDER.indexOf(b.edge) || a.position - b.position);
  const supportById = new Map(evaluation.supports.map((s) => [s.earId, s]));
  const chosenIds = evaluation.supports.map((s) => s.earId);
  const draftIsRecommended = recommended != null && sameSet(recommended, chosenIds);
  const planDiffersFromDraft = overview.state === 'installed' && !sameSet(overview.plan.supportIds, chosenIds);

  const commitZones = (edge: FrameEdge, text: string) => {
    const parsed = parseZoneText(text);
    setErrors((prev) => ({ ...prev, [`z-${edge}`]: !parsed.ok }));
    if (parsed.ok) onSetZones(edge, parsed.zones);
  };
  const commitEars = (edge: FrameEdge, text: string) => {
    const parsed = parsePositionText(text);
    setErrors((prev) => ({ ...prev, [`e-${edge}`]: !parsed.ok }));
    if (parsed.ok) onSetEars(edge, parsed.positions);
  };
  const numberPatch = (key: 'anchorShearN' | 'anchorTensionN') => (event: React.ChangeEvent<HTMLInputElement>) => {
    onSpecPatch({ [key]: event.target.value === '' ? null : Number(event.target.value) });
  };

  const pill = overview.state === 'installed' ? { cls: 'ok', text: '安装态' }
    : overview.state === 'stale' ? { cls: 'warn', text: '方案已失效' }
    : evaluation.status === 'pass' ? { cls: 'ready', text: '校核通过' }
    : evaluation.status === 'fail' ? { cls: 'bad', text: '校核未通过' }
    : { cls: '', text: '数据缺失' };

  return <section className="panel-body mounting-panel">
    <div className="panel-heading"><div><span className="eyebrow">MOUNTING CHECK</span><h2>挂装校核</h2></div><span className={`mount-pill ${pill.cls}`}>{pill.text}</span></div>
    <p className="panel-intro">把玻璃与铅条折算成面板重量，按最近支点分配到框体实有安装区内的挂耳，校核两个规定受力方向。</p>

    <div className="mount-subhead"><Weight size={14} /> 面板重量折算</div>
    <div className="mount-stats">
      <div><span>面板总重</span><strong>{evaluation.totalKg.toFixed(2)}<small> kg · {evaluation.totalN.toFixed(0)} N</small></strong></div>
      <div><span>玻璃 / 铅条</span><strong>{evaluation.glassKg.toFixed(2)} / {evaluation.leadKg.toFixed(2)}<small> kg</small></strong></div>
      <div><span>重心位置</span><strong>{evaluation.cg ? `${Math.round((evaluation.cg.x / PANEL_W_CM) * 100)}% · ${Math.round((evaluation.cg.y / PANEL_H_CM) * 100)}%` : '—'}<small>{evaluation.cg ? '宽向 · 高向' : ''}</small></strong></div>
    </div>
    <p className="mount-hint">玻璃按 面积×厚度×{GLASS_DENSITY_KG_M3}kg/m³ 折算；铅条网络按 H 型 {LEAD_LINEAR_KG_PER_M['H came']}kg/m、铜箔 {LEAD_LINEAR_KG_PER_M.foil}kg/m 计入接缝中点。</p>

    <div className="mount-diagram"><MountingDiagram document={document} evaluation={evaluation} /></div>
    <div className="mount-legend">
      <span><i style={{ background: '#3f6b54' }} />启用支点</span>
      <span><i style={{ background: '#fffefa', border: '1px solid #9aa394' }} />可用挂耳</span>
      <span><i style={{ background: '#b0483e' }} />超限支点</span>
      <span><i style={{ background: '#7d9b84', borderRadius: 2, height: 4, marginTop: 2 }} />安装区</span>
      <span><i style={{ background: '#c08a3e' }} />重心 / 建议加支点</span>
    </div>

    <div className="mount-subhead"><Ruler size={14} /> 外框与墙体录入</div>
    <div className="mount-form">
      <label>墙体类型
        <select value={spec.wall} onChange={(event) => onSpecPatch({ wall: event.target.value as MountingSpec['wall'] })}>
          {WALL_OPTIONS.map((option) => <option key={option.label} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label>挂耳挑出距离 (mm)
        <input type="number" min={0} value={spec.standoffMm} onChange={(event) => onSpecPatch({ standoffMm: Math.max(0, Number(event.target.value) || 0) })} />
      </label>
      <label>方向一 · 竖向剪切上限 (N)
        <input type="number" min={0} placeholder="未录入" value={spec.anchorShearN ?? ''} onChange={numberPatch('anchorShearN')} />
      </label>
      <label>方向二 · 法向拉拔上限 (N)
        <input type="number" min={0} placeholder="未录入" value={spec.anchorTensionN ?? ''} onChange={numberPatch('anchorTensionN')} />
      </label>
      <label>规定水平力系数
        <input type="number" min={0} step={0.01} value={spec.suctionCoeff} onChange={(event) => onSpecPatch({ suctionCoeff: Math.max(0, Number(event.target.value) || 0) })} />
      </label>
    </div>
    <p className="mount-hint">规定受力方向：方向一 竖向（重力剪切）；方向二 垂直墙面（拉拔 = 挑出倾覆分量 + 水平力系数×分担剪力）。两个方向的锚栓承载上限分别录入。</p>

    {EDGE_ORDER.map((edge) => {
      const zones = spec.zones.filter((zone) => zone.edge === edge);
      const ears = spec.ears.filter((ear) => ear.edge === edge).sort((a, b) => a.position - b.position);
      const zonesText = zones.map((zone) => `${zone.start}-${zone.end}`).join(', ');
      const earsText = ears.map((ear) => ear.position).join(', ');
      return <div className="mount-edge" key={edge}>
        <div className="mount-edge-head">
          <strong>{EDGE_LABEL[edge]}</strong><small>{EDGE_LENGTH_CM[edge]}cm</small>
          <label className="mount-bearing"><input type="checkbox" checked={spec.edges[edge].loadBearing} onChange={() => onToggleEdge(edge)} /> 承力边</label>
        </div>
        <input aria-label={`${EDGE_LABEL[edge]}安装区`} key={`z-${edge}-${zonesText}`} defaultValue={zonesText} placeholder="安装区（cm），如 15-105, 130-160"
          className={errors[`z-${edge}`] ? 'error' : ''}
          onBlur={(event) => commitZones(edge, event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); }} />
        <input aria-label={`${EDGE_LABEL[edge]}挂耳`} key={`e-${edge}-${earsText}`} defaultValue={earsText} placeholder="挂耳位置（cm），如 30, 90"
          className={errors[`e-${edge}`] ? 'error' : ''}
          onBlur={(event) => commitEars(edge, event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); }} />
      </div>;
    })}
    {invalidEars.length > 0 && <p className="mount-warning">不可用挂耳：{invalidEars.map((ear) => `${EDGE_LABEL[ear.edge]} ${ear.position}cm（${invalidEarReason(spec, ear)}）`).join('；')}。支点只能落在框体实有安装区，以上挂耳不参与承载。</p>}

    <div className="mount-subhead"><Anchor size={14} /> 各支点反力</div>
    {validEars.length ? <table className="mount-table">
      <thead><tr><th>支点</th><th>分担重量</th><th>方向一 · 剪力</th><th>方向二 · 拉拔</th><th>状态</th></tr></thead>
      <tbody>
        {validEars.map((ear) => {
          const support = supportById.get(ear.id);
          if (!support) return <tr className="off" key={ear.id}>
            <td><label><input type="checkbox" checked={false} onChange={() => onToggleSupport(ear.id)} /> {EDGE_LABEL[ear.edge]} · {ear.position}cm</label></td>
            <td colSpan={3}>未启用（勾选纳入方案）</td><td>—</td>
          </tr>;
          return <tr className={support.ok ? '' : 'over'} key={ear.id}>
            <td><label><input type="checkbox" checked onChange={() => onToggleSupport(ear.id)} /> {EDGE_LABEL[support.edge]} · {support.position}cm</label>
              <span className="cell-sub">覆盖区间 {Math.round(support.interval[0])}–{Math.round(support.interval[1])}cm</span></td>
            <td>{support.tributaryKg.toFixed(2)}kg<span className="cell-sub">{support.tributaryPieces} 块玻璃</span></td>
            <td>{support.shearN.toFixed(1)}N<span className="cell-sub">利用率 {formatUtil(support.shearUtil)}</span></td>
            <td>{support.tensionN.toFixed(1)}N<span className="cell-sub">利用率 {formatUtil(support.tensionUtil)}</span></td>
            <td>{support.ok ? '合格' : '超限'}</td>
          </tr>;
        })}
      </tbody>
    </table> : <p className="mount-note">暂无有效挂耳。请在上方承力边的安装区内录入挂耳位置。</p>}
    <p className="mount-hint">荷载按最近支点归属分配：不跨未承力框边传力，偏心布局会直接体现为各支点反力差。</p>

    {evaluation.overLimit.length > 0 && <div className="mount-overlist">
      <strong>超限片区（{evaluation.overLimit.length}）</strong>
      {evaluation.overLimit.map((support) => <p key={support.earId}>
        {EDGE_LABEL[support.edge]} {support.position}cm 支点 · 覆盖区间 {Math.round(support.interval[0])}–{Math.round(support.interval[1])}cm · {support.tributaryPieces} 块玻璃 {support.tributaryKg.toFixed(2)}kg
        {support.shearUtil != null && support.shearUtil > 1 ? ` · 剪力 ${support.shearN.toFixed(1)}N 超上限 ${spec.anchorShearN}N` : ''}
        {support.tensionUtil != null && support.tensionUtil > 1 ? ` · 拉拔 ${support.tensionN.toFixed(1)}N 超上限 ${spec.anchorTensionN}N` : ''}
      </p>)}
    </div>}

    {evaluation.eccentricity && <p className={`mount-ecc ${evaluation.eccentricity.over ? 'over' : ''}`}>
      <Crosshair size={13} /> 反力中心偏移 {evaluation.eccentricity.exPct.toFixed(1)}% / {evaluation.eccentricity.eyPct.toFixed(1)}% · 偏心扭矩 {evaluation.eccentricity.torqueNcm.toFixed(1)} N·cm
      {evaluation.eccentricity.over ? ' · 偏大，建议按下文提示增设支点' : ''}
    </p>}

    <div className="mount-subhead"><ListChecks size={14} /> 支点方案</div>
    <div className="mount-recommend">
      {evaluation.status === 'incomplete'
        ? <p>补齐墙体与锚栓承载数据后，才能给出最少支点方案。</p>
        : recommended == null
          ? <p>即使启用全部有效挂耳仍有超限，请先按下方建议在相应边段增设挂耳，或提高锚栓承载上限。</p>
          : draftIsRecommended
            ? <p>当前选择即最少支点方案（{recommended.length} 个支点），各局部载荷均不超限。</p>
            : <p>推荐最少支点方案：{recommended.length} 个支点（当前启用 {evaluation.supports.length} 个），各局部载荷均不超限。<button onClick={() => onApplyPlan(recommended)}>应用推荐</button></p>}
    </div>

    {evaluation.suggestions.length > 0 && <div>
      <div className="mount-subhead"><Wrench size={14} /> 应加支点的边段</div>
      {evaluation.suggestions.map((suggestion) => <div className="mount-suggest-row" key={suggestion.id}>
        <span>{EDGE_LABEL[suggestion.edge]} · {suggestion.position}cm</span>
        <small>{suggestion.reason}</small>
        <button onClick={() => onAddEar(suggestion.edge, suggestion.position)}><Plus size={13} /> 添加挂耳</button>
      </div>)}
    </div>}

    {overview.state === 'installed' && <div className="mount-banner ok">
      <ShieldCheck size={15} />
      <div>安装态 · 挂装方案有效：{overview.plan.supportIds.length} 个支点 · 总重 {overview.plan.totalKg.toFixed(2)}kg · 确认于 {formatDate(overview.plan.confirmedAt)}
        {planDiffersFromDraft && <small>当前支点勾选与已确认方案不一致，重新确认后才生效。</small>}
      </div>
    </div>}
    {overview.state === 'stale' && <div className="mount-banner warn">
      <TriangleAlert size={15} />
      <div>拼片、铅条或挂装参数已变更，原校核（{formatDate(overview.plan.confirmedAt)} 确认）已失效，不得继续按旧方案安装。</div>
      {evaluation.status === 'pass' && <button onClick={onConfirm}>重新确认方案</button>}
    </div>}
    {overview.state === 'unchecked' && evaluation.status === 'pass' && <div className="mount-banner ready">
      <ShieldCheck size={15} />
      <div>校核通过：{evaluation.supports.length} 个支点在两个规定方向上的反力均不超限，可确认为可安装方案。</div>
      <button onClick={onConfirm}>确认挂装方案</button>
    </div>}
    {evaluation.status === 'fail' && <div className="mount-banner bad">
      <CircleAlert size={15} />
      <div>校核未通过：{evaluation.overLimit.length} 个支点超限。请增设支点、调整布局或提高锚栓承载上限。</div>
    </div>}
    {evaluation.status === 'incomplete' && <div className="mount-banner muted">
      <CircleAlert size={15} />
      <div>数据缺失：{evaluation.missing.join('、')}。缺少墙体或承载数据时不作通过推定，补齐后方可校核。</div>
    </div>}
  </section>;
}
