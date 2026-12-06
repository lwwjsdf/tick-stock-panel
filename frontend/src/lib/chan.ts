/**
 * 缠论结构数据层 — 消费 tsp-ops adapter(:3021) /chan.json（stockmind 本地 PG, QFQ 日线）。
 *
 * 坐标为 (time: ISO YYYY-MM-DD, val) 与 KlineRow.date 对齐；
 * baseURL 用 location.hostname，桌面 127.0.0.1 与手机局域网 IP 都自适配。
 * adapter 不可达时返回 isError，图表降级不阻塞。
 *
 * 关联: stockmind#86 / tsp-ops/docs/chan-overlay-spec.md v1.0
 */

export interface ChanPoint { time: string; val: number }
export interface ChanBi { idx: number; dir: 'up' | 'down'; sure: boolean; begin: ChanPoint; end: ChanPoint }
export interface ChanSeg { idx: number; dir: 'up' | 'down'; sure: boolean; start: ChanPoint; end: ChanPoint }
export interface ChanZs { begin_time: string; end_time: string; low: number; high: number; mid: number }
export interface ChanBsp { time: string; is_buy: boolean; types: string[]; price: number }

export interface ChanStructure {
  ok: boolean
  symbol: string
  level: string
  qfq: boolean
  window_begin: string
  generated_at: string
  error?: string
  /** chan 窗口内 QFQ 收盘价序列(逐日)，前端用它把坐标换算到本图价格空间 */
  bars: { time: string; close: number }[]
  bi: ChanBi[]
  seg: ChanSeg[]
  zs: ChanZs[]
  bsp: ChanBsp[]
  counts: { bi: number; seg: number; zs: number; bsp: number }
  current: {
    price: number | null
    last_bi_dir: string | null
    last_seg_dir: string | null
    last_seg_sure: boolean | null
    latest_bsp: { time?: string; type?: string; is_buy?: boolean; price?: number } | null
    key_levels: Record<string, number | null> | null
  }
}

export interface ChanEnabled {
  bi: boolean
  seg: boolean
  zs: boolean
  bsp: boolean
}

export const DEFAULT_CHAN_ENABLED: ChanEnabled = { bi: true, seg: true, zs: true, bsp: true }

/** adapter 与面板同机部署：hostname 跟随用户从哪打开面板（本机/局域网手机）。 */
const CHAN_ADAPTER = `http://${window.location.hostname}:3021`

export async function fetchChanStructure(symbol: string): Promise<ChanStructure> {
  const response = await fetch(`${CHAN_ADAPTER}/chan.json?symbol=${encodeURIComponent(symbol)}`)
  if (!response.ok) throw new Error(`缠论服务 HTTP ${response.status}`)
  const data = (await response.json()) as ChanStructure
  if (!data.ok) throw new Error(data.error || '缠论结构不可用')
  return data
}
