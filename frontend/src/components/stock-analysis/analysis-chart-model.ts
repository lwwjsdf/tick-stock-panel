import type { AnnotationData } from '@/components/charts/ChartAnnotations'
import type { KlineRow, LevelSeries } from '@/lib/api'
import type { OHLC } from '@/lib/chart-types'
import type { PlotSeries } from '@/lib/lightweight-model'
import { validDailyRows } from '@/lib/lightweight-model'
import type { ChanEnabled, ChanStructure } from '@/lib/chan'

/**
 * 个股分析「关键价位」图表的纯数据模型。
 *
 * 渲染交给 lightweight-charts（FinancialPlot），这里只负责把后端 rows / levels /
 * 带状指标序列转换成绘图序列与标注，并提供十字线命中判断，便于单测覆盖。
 */

// ===== 价位类型(与后端 levels.py 的 LEVEL_TYPES 对齐) =====
export type LevelType = 'sr' | 'pivot' | 'extreme' | 'boll' | 'keltner_s' | 'keltner_m' | 'keltner_l' | 'atr_stop' | 'gap' | 'fib' | 'round'

export interface PriceLevel {
  value: number
  label: string
  type: LevelType
  side: 'resistance' | 'support' | 'neutral'
  strength?: 'strong' | 'medium' | 'weak'
  /** 档位(仅 pivot 有):0=P, 1=R1/S1, 2=R2/S2, 3=R3/S3 */
  rank?: number
}

/** 价位组开关配置:label = 按钮文案,color = 画线颜色 */
export const LEVEL_GROUPS: { key: LevelType; label: string; color: string }[] = [
  { key: 'sr',       label: '压力支撑',  color: '#F97316' },   // 橙(成交密集区,价量驱动)
  { key: 'pivot',    label: '枢轴点',    color: '#8B5CF6' },   // 紫
  { key: 'extreme',  label: '前高前低',  color: '#EAB308' },   // 黄
  { key: 'boll',     label: '布林带',    color: '#F97316' },   // 橙(MA20±2σ 曲线)
  { key: 'keltner_s',label: 'Keltner短期',  color: '#06B6D4' },   // 青(MA20±2ATR 曲线)
  { key: 'keltner_m',label: 'Keltner中期',  color: '#22D3EE' },   // 浅青(MA60±2.5ATR 曲线)
  { key: 'keltner_l',label: 'Keltner长期',  color: '#67E8F9' },   // 更浅青(MA120±3ATR 曲线)
  { key: 'atr_stop', label: 'ATR波动通道',  color: '#EF4444' },   // 红(警示)
  { key: 'gap',      label: '缺口位',    color: '#EC4899' },   // 粉
  { key: 'fib',      label: '斐波那契',  color: '#F59E0B' },   // 金
  { key: 'round',    label: '整数关口',  color: '#71717A' },   // 灰(心理位,弱视觉)
]

/** 带状曲线指标(按组渲染成曲线，而不是水平价位线) */
const CURVE_GROUP_TYPES = new Set<LevelType>(['boll', 'keltner_s', 'keltner_m', 'keltner_l', 'atr_stop'])

// 通道曲线元数据(单一数据源):供绘图序列和右侧预留带标签共用。
//   alignedKey: 与 rows 日期对齐后的 series key
//   group:      所属价位开关组(开关该组即开关这条曲线)
//   endLabel:   右侧端点的文字前缀
export const CURVE_DEFS: { alignedKey: string; group: LevelType; endLabel: string; color: string; dashed?: boolean }[] = [
  { alignedKey: 'boll_upper',     group: 'boll',      endLabel: '布林上轨', color: '#F97316', dashed: true },
  { alignedKey: 'boll_lower',     group: 'boll',      endLabel: '布林下轨', color: '#F97316', dashed: true },
  { alignedKey: 'boll_mid',       group: 'boll',      endLabel: '布林中轨', color: '#FB923C', dashed: false },
  { alignedKey: 'keltner_s_upper',group: 'keltner_s', endLabel: 'Keltner短上', color: '#06B6D4', dashed: true },
  { alignedKey: 'keltner_s_lower',group: 'keltner_s', endLabel: 'Keltner短下', color: '#06B6D4', dashed: true },
  { alignedKey: 'keltner_m_upper',group: 'keltner_m', endLabel: 'Keltner中上', color: '#22D3EE', dashed: true },
  { alignedKey: 'keltner_m_lower',group: 'keltner_m', endLabel: 'Keltner中下', color: '#22D3EE', dashed: true },
  { alignedKey: 'keltner_l_upper',group: 'keltner_l', endLabel: 'Keltner长上', color: '#67E8F9', dashed: true },
  { alignedKey: 'keltner_l_lower',group: 'keltner_l', endLabel: 'Keltner长下', color: '#67E8F9', dashed: true },
  { alignedKey: 'atr_stop',       group: 'atr_stop',  endLabel: 'ATR下轨', color: '#EF4444', dashed: true },
  { alignedKey: 'atr_tp',         group: 'atr_stop',  endLabel: 'ATR上轨', color: '#F87171', dashed: true },
]

/** 画布右侧预留给价位/曲线标签的空白带宽度 (px) */
export const ANALYSIS_LABEL_BAND_PX = 148
export const LEVEL_LINE_OPACITY = 0.7
export const LEVEL_LINE_DIM_OPACITY = 0.12
export const LEVEL_LINE_WIDTH = 1
export const LEVEL_LINE_HIT_WIDTH = 2
const CURVE_COLOR_NORMAL_SUFFIX = 'CC'
const CURVE_COLOR_DIM_SUFFIX = '1F'
const VOL_UP = 'rgba(199,64,64,0.55)'
const VOL_DOWN = 'rgba(45,155,101,0.55)'

// ===== 预留:标记 / 区间(后续新闻面、事件区间用) =====
export interface ChartMarker {
  date: string
  label?: string
  color?: string
  above?: boolean
}
export interface ChartRange {
  start: string
  end: string
  label?: string
  color?: string
}

export interface AnalysisChartInput {
  rows: KlineRow[]
  levels?: Record<LevelType, PriceLevel[]>
  /** 带状曲线指标(布林带/Keltner/ATR)的每日序列 —— 画成跟随时间漂移的曲线 */
  series?: LevelSeries
  /** series 数据对应的日期数组(与 series 各数组对齐) */
  seriesDates?: string[]
  activeTypes: Iterable<LevelType>
  pivotRank?: 1 | 2 | 3
  /** 双向联动高亮:当前悬浮的价位键(levelKey)或曲线组(group) */
  hoveredKey?: string | null
  precision?: number
  markers?: ChartMarker[]
  ranges?: ChartRange[]
  /** 缠论叠加层(stockmind#86): adapter /chan.json 结构 + 四路开关 */
  chan?: { data: ChanStructure; enabled: ChanEnabled } | null
}

/** 红涨绿跌(与蜡烛同色系): 上笔/上段红, 下笔/下段绿 */
const CHAN_UP = '#C74040'
const CHAN_DOWN = '#2D9B65'
const CHAN_ZS_FILL = 'rgba(249,115,22,0.16)'
const CHAN_WARN = '#F97316'

/** 缠论结构 → 绘图图元(笔/线段折线、中枢矩形、BSP标记) + 口径偏差检测。
 *
 * 价格空间换算: chan 在 stockmind PG 前复权价上计算,本图蜡烛可能是原始价——
 * 逐日 ratio = 本图蜡烛收盘 / chan QFQ收盘,把所有坐标换算到本图价格空间。
 * 锚定图上数据本身,与两侧复权因子谁对谁错无关(002396 实测 PG 因子 2026-09 前缺事件)。 */
export function buildChanOverlay(
  chan: ChanStructure,
  enabled: ChanEnabled,
  rows: OHLC[],
  dateIndex: Map<string, number>,
): Pick<AnnotationData, 'zones' | 'segments' | 'markers' | 'readouts'> {
  const zones: NonNullable<AnnotationData['zones']> = []
  const segments: NonNullable<AnnotationData['segments']> = []
  const markers: NonNullable<AnnotationData['markers']> = []
  const readouts: NonNullable<AnnotationData['readouts']> = []

  // 防御: 旧缓存可能缺 bars 字段（bars 加入前生成的 structure 缓存），
  // 缺 bars 时不做换算直接用原值并降级提示，绝不允许渲染抛错（#86 旧缓存崩溃事故）
  const qfqClose = new Map((chan.bars ?? []).map(bar => [bar.time, bar.close]))
  const toChart = (time: string, val: number): number => {
    const index = dateIndex.get(time)
    if (index == null) return val
    const qc = qfqClose.get(time)
    const cc = rows[index].close
    return qc && cc > 0 ? val * (cc / qc) : val
  }

  if (enabled.bi) {
    for (const bi of chan.bi) {
      segments.push({
        points: [{ time: bi.begin.time, value: toChart(bi.begin.time, bi.begin.val) },
                 { time: bi.end.time, value: toChart(bi.end.time, bi.end.val) }],
        color: bi.dir === 'up' ? CHAN_UP : CHAN_DOWN,
        width: 1,
        dashed: !bi.sure,
      })
    }
  }
  if (enabled.seg) {
    for (const seg of chan.seg) {
      segments.push({
        points: [{ time: seg.start.time, value: toChart(seg.start.time, seg.start.val) },
                 { time: seg.end.time, value: toChart(seg.end.time, seg.end.val) }],
        color: seg.dir === 'up' ? CHAN_UP : CHAN_DOWN,
        width: 2.5,
        dashed: !seg.sure,
      })
    }
  }
  if (enabled.zs) {
    for (const zs of chan.zs) {
      // 中枢上下界按区间末日 ratio 换算:右边缘与图对齐;跨除权日的左边缘为近似值
      const low = toChart(zs.end_time, zs.low)
      const high = toChart(zs.end_time, zs.high)
      zones.push({
        start: zs.begin_time, end: zs.end_time, low, high,
        color: CHAN_ZS_FILL, label: `中枢 ${low.toFixed(2)}–${high.toFixed(2)}`,
      })
    }
  }
  if (enabled.bsp) {
    for (const bsp of chan.bsp) {
      const type = bsp.types.join(',') || '?'
      markers.push({
        time: bsp.time, value: toChart(bsp.time, bsp.price), buy: bsp.is_buy,
        text: `${type}${bsp.is_buy ? '买' : '卖'}`,
        color: bsp.is_buy ? CHAN_UP : CHAN_DOWN,
      })
    }
  }

  // 口径错配检测(老李硬规则): 换算后坐标应落在同日期蜡烛 [low, high] 区间内;
  // 区间外偏差 >5% 才报错。窗口对齐: 缠论窗口(2025-09-04起)短于K线窗口属正常,
  // 只校验落在蜡烛区间内的点。
  let mismatched = 0, checked = 0
  const check = (time: string, val: number) => {
    const index = dateIndex.get(time)
    if (index == null) return
    const candle = rows[index]
    if (!candle.low || !candle.high || candle.low <= 0) return
    checked += 1
    const v = toChart(time, val)
    const nearest = v < candle.low ? candle.low : v > candle.high ? candle.high : v
    if (Math.abs(v - nearest) / nearest > 0.05) mismatched += 1
  }
  if (enabled.bi) for (const bi of chan.bi) { check(bi.begin.time, bi.begin.val); check(bi.end.time, bi.end.val) }
  if (enabled.bsp) for (const bsp of chan.bsp) check(bsp.time, bsp.price)

  const gen = chan.generated_at ? chan.generated_at.slice(5, 16).replace('T', ' ') : ''
  readouts.push({
    text: `缠论 QFQ结构·本图价格坐标 ${chan.window_begin}起 · ${gen}`,
    color: '#71717A',
  })
  if (checked > 0 && mismatched > 0) {
    readouts.push({ text: `⚠ 坐标与K线偏差>5% ×${mismatched}（数据口径异常）`, color: CHAN_WARN })
  }

  return {
    ...(zones.length ? { zones } : {}),
    ...(segments.length ? { segments } : {}),
    ...(markers.length ? { markers } : {}),
    readouts,
  }
}

export interface AnalysisChartModel {
  rows: OHLC[]
  dates: string[]
  dateIndex: Map<string, number>
  series: PlotSeries[]
  annotations: AnnotationData
  /** 当前可悬浮的键:水平价位(levelKey) + 已开启曲线组(group) */
  hoverKeys: Set<string>
  hitLines: { key: string; value: number }[]
  hitCurves: { key: string; values: (number | null)[] }[]
}

/** 价位唯一标识: 同类型同价格视为同一点位(用于联动高亮)。 */
export function levelKey(type: string, value: number): string {
  return `${type}-${value.toFixed(2)}`
}

export function strengthColor(strength: string | undefined, base: string): string {
  // strong 用实色,medium 用 0.85,weak 用 0.55 透明
  if (strength === 'weak') return base + '8C'
  if (strength === 'medium') return base + 'D9'
  return base
}

function normalizeRows(rows: KlineRow[]): OHLC[] {
  const mapped = rows.map(row => ({
    date: typeof row.date === 'string' ? row.date.slice(0, 10) : String(row.date),
    open: Number(row.open),
    high: Number(row.high),
    low: Number(row.low),
    close: Number(row.close),
    volume: row.volume != null && Number.isFinite(Number(row.volume)) ? Number(row.volume) : undefined,
  }))
  return validDailyRows(mapped)
}

/** 把后端 series(按 seriesDates 对齐)映射到图表 rows 的 dates 顺序,缺失填 null。 */
function alignChannels(series: LevelSeries | undefined, seriesDates: string[] | undefined, dates: string[]): Record<string, (number | null)[]> {
  const aligned: Record<string, (number | null)[]> = {}
  if (!series || !seriesDates?.length) return aligned
  const sourceIndex = new Map(seriesDates.map((date, index) => [date, index]))
  const align = (values: (number | null)[] | undefined): (number | null)[] => dates.map(date => {
    if (!values) return null
    const index = sourceIndex.get(date)
    return index == null ? null : values[index] ?? null
  })
  if (series.boll) {
    aligned.boll_upper = align(series.boll.upper)
    aligned.boll_lower = align(series.boll.lower)
    if (series.boll.mid) aligned.boll_mid = align(series.boll.mid)
  }
  for (const [key, value] of [['keltner_s', series.keltner_s], ['keltner_m', series.keltner_m], ['keltner_l', series.keltner_l]] as const) {
    if (!value) continue
    aligned[`${key}_upper`] = align(value.upper)
    aligned[`${key}_lower`] = align(value.lower)
  }
  if (series.atr) {
    aligned.atr_stop = align(series.atr.stop_loss)
    aligned.atr_tp = align(series.atr.take_profit)
  }
  return aligned
}

export interface CollectedPriceLine { value: number; label: string; color: string; type: string }

/** 收集要画的水平价位线(按开启的组 + 枢轴档位 + 强度配色)。通道组走曲线,不在此画线。 */
export function collectPriceLines(
  levels: Record<LevelType, PriceLevel[]> | undefined,
  active: Set<LevelType>,
  pivotRank: 1 | 2 | 3,
): CollectedPriceLine[] {
  if (!levels) return []
  const out: CollectedPriceLine[] = []
  for (const group of LEVEL_GROUPS) {
    if (!active.has(group.key)) continue
    for (const point of levels[group.key] ?? []) {
      if (point.type === 'pivot' && point.rank !== undefined && point.rank > pivotRank) continue
      if (CURVE_GROUP_TYPES.has(point.type)) continue
      out.push({ value: point.value, label: point.label, color: strengthColor(point.strength, group.color), type: point.type })
    }
  }
  return out
}

function curveState(hoveredKey: string | null, group: LevelType): 'normal' | 'hit' | 'dim' {
  if (hoveredKey == null) return 'normal'
  return hoveredKey === group ? 'hit' : 'dim'
}

function curveLineColor(color: string, state: 'normal' | 'hit' | 'dim'): string {
  if (state === 'hit') return color
  return color + (state === 'dim' ? CURVE_COLOR_DIM_SUFFIX : CURVE_COLOR_NORMAL_SUFFIX)
}

function curveLabelColor(color: string, state: 'normal' | 'hit' | 'dim'): string {
  return state === 'dim' ? color + CURVE_COLOR_DIM_SUFFIX : color
}

export function buildAnalysisChartModel(input: AnalysisChartInput): AnalysisChartModel {
  const precision = input.precision ?? 2
  const rows = normalizeRows(input.rows)
  const dates = rows.map(row => row.date)
  const dateIndex = new Map(dates.map((date, index) => [date, index]))
  const active = new Set(input.activeTypes)
  const pivotRank = input.pivotRank ?? 1
  const hoveredKey = input.hoveredKey ?? null
  const dimming = hoveredKey != null
  const aligned = alignChannels(input.series, input.seriesDates, dates)

  const series: PlotSeries[] = [{
    id: 'price', type: 'Candlestick', pane: 0,
    data: rows.map(row => ({ time: row.date, open: row.open, high: row.high, low: row.low, close: row.close })),
  }]
  series.push({
    id: 'volume', type: 'Volume', pane: 1, priceFormat: 'volume',
    data: rows.map(row => ({
      time: row.date,
      value: row.volume ?? 0,
      color: row.close >= row.open ? VOL_UP : VOL_DOWN,
    })),
  })

  const hitCurves: AnalysisChartModel['hitCurves'] = []
  for (const def of CURVE_DEFS) {
    if (!active.has(def.group)) continue
    const values = aligned[def.alignedKey]
    if (!values || !values.some(value => value != null)) continue
    const state = curveState(hoveredKey, def.group)
    series.push({
      id: `curve:${def.alignedKey}`, type: 'Line', pane: 0,
      color: curveLineColor(def.color, state),
      lineWidth: state === 'hit' ? 2 : 1,
      precision,
      data: values.map((value, index) => value == null ? { time: dates[index] } : { time: dates[index], value }),
    })
    hitCurves.push({ key: def.group, values })
  }

  const horizontal = collectPriceLines(input.levels, active, pivotRank)
  const lines: NonNullable<AnnotationData['priceLines']> = []
  const hoveredLines: NonNullable<AnnotationData['priceLines']> = []
  for (const line of horizontal) {
    const key = levelKey(line.type, line.value)
    const hit = hoveredKey === key
    const entry = {
      value: line.value,
      label: `${line.label} ${line.value.toFixed(precision)}`,
      color: line.color,
      opacity: dimming ? (hit ? 1 : LEVEL_LINE_DIM_OPACITY) : LEVEL_LINE_OPACITY,
      width: hit ? LEVEL_LINE_HIT_WIDTH : LEVEL_LINE_WIDTH,
      labelPriority: hit ? 3 : 2,
    }
    ;(hit ? hoveredLines : lines).push(entry)
  }
  // 通道曲线最新值:右侧预留带内只画文字标签(不画水平线),与旧图 endLabel 位置一致。
  for (const def of CURVE_DEFS) {
    if (!active.has(def.group)) continue
    const values = aligned[def.alignedKey]
    if (!values) continue
    let lastValue: number | null = null
    for (let index = values.length - 1; index >= 0; index--) {
      if (values[index] != null) { lastValue = values[index]; break }
    }
    if (lastValue == null) continue
    const state = curveState(hoveredKey, def.group)
    lines.push({
      value: lastValue,
      label: `${def.endLabel} ${lastValue.toFixed(precision)}`,
      color: curveLabelColor(def.color, state),
      noLine: true,
      opacity: 1,
      labelPriority: state === 'hit' ? 3 : 1,
    })
  }
  lines.push(...hoveredLines)

  const labels = (input.markers ?? []).flatMap(marker => {
    const index = dateIndex.get(marker.date)
    if (index == null) return []
    const row = rows[index]
    return [{
      time: row.date,
      value: marker.above ? row.high : row.low,
      text: marker.label ?? '',
      ...(marker.color ? { color: marker.color } : {}),
    }]
  })

  const annotations: AnnotationData = {
    dates,
    priceLines: lines,
    ...(labels.length > 0 ? { labels } : {}),
    ...(input.ranges?.length ? { ranges: input.ranges.map(range => ({ ...range })) } : {}),
    ...(input.chan?.data ? buildChanOverlay(input.chan.data, input.chan.enabled, rows, dateIndex) : {}),
  }

  const hoverKeys = new Set<string>()
  for (const line of horizontal) hoverKeys.add(levelKey(line.type, line.value))
  for (const curve of hitCurves) hoverKeys.add(curve.key)

  return {
    rows, dates, dateIndex, series, annotations, hoverKeys,
    hitLines: horizontal.map(line => ({ key: levelKey(line.type, line.value), value: line.value })),
    hitCurves,
  }
}

/**
 * 十字线命中:按像素容差返回最近的价位键(水平价位优先于曲线)。
 * pricePerPixel = 竖轴 1px 对应的价格,用于把价格差换算成像素。
 */
export function hitTestAnalysis(
  model: AnalysisChartModel,
  price: number,
  pricePerPixel: number,
  index: number,
  tolerancePx = 6,
): string | null {
  if (!Number.isFinite(price) || !Number.isFinite(pricePerPixel) || pricePerPixel <= 0) return null
  if (!Number.isInteger(index) || index < 0 || index >= model.dates.length) return null
  let best: { key: string; distance: number } | null = null
  for (const line of model.hitLines) {
    const distance = Math.abs(price - line.value) / pricePerPixel
    if (distance <= tolerancePx && (!best || distance < best.distance)) best = { key: line.key, distance }
  }
  for (const curve of model.hitCurves) {
    const value = curve.values[index]
    if (value == null || !Number.isFinite(value)) continue
    const distance = Math.abs(price - value) / pricePerPixel
    if (distance <= tolerancePx && (!best || distance < best.distance)) best = { key: curve.key, distance }
  }
  return best?.key ?? null
}
