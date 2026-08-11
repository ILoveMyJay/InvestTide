import { MacroIndicator } from '../types';

// FRED 序列 ID 与 MacroIndicator 类型对照表
const SERIES_TYPE_MAP: Record<string, 'pce' | 'cpi' | 'unemployment'> = {
  PCEPILFE: 'pce',
  CPIAUCSL: 'cpi',
  UNRATE: 'unemployment',
};

/**
 * 从 FRED (Federal Reserve Bank of St. Louis) API 获取单个宏观经济指标序列
 * 
 * @param apiKey FRED API 密钥
 * @param seriesId 序列 ID (如 PCEPILFE, CPIAUCSL, UNRATE)
 * @returns MacroIndicator 对象
 */
export async function fetchFredData(apiKey: string, seriesId: string): Promise<MacroIndicator> {
  const indicatorType = SERIES_TYPE_MAP[seriesId] || 'cpi';
  
  if (!apiKey) {
    console.warn(`[FRED] API Key 未提供，跳过抓取序列 ${seriesId}`);
    return {
      indicatorType,
      dataJson: { error: 'FRED API Key is missing' },
      period: new Date().toISOString().split('T')[0],
    };
  }

  const params = new URLSearchParams({
    series_id: seriesId,
    api_key: apiKey,
    file_type: 'json',
    sort_order: 'desc',
    limit: '12',
    observation_start: '2025-01-01',
  });

  const url = `https://api.stlouisfed.org/fred/series/observations?${params.toString()}`;

  console.log(`[FRED] 开始抓取 FRED 指标数据 (${seriesId} / ${indicatorType})...`);

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      console.warn(`[FRED] 请求失败 [${response.status}] series_id=${seriesId}: ${response.statusText}`);
      return {
        indicatorType,
        dataJson: { error: `HTTP ${response.status} ${response.statusText}` },
        period: new Date().toISOString().split('T')[0],
      };
    }

    const json: any = await response.json();
    const observations = json.observations || [];
    // 假设按降序排列，最新观测值在第0项
    const latestDate = observations[0]?.date || new Date().toISOString().split('T')[0];

    console.log(`[FRED] 抓取成功 (${seriesId}), 最新数据日期: ${latestDate}, 获取记录数: ${observations.length}`);

    return {
      indicatorType,
      dataJson: json,
      period: latestDate,
    };
  } catch (error) {
    console.error(`[FRED] fetchFredData 异常 (${seriesId}):`, error);
    return {
      indicatorType,
      dataJson: { error: String(error) },
      period: new Date().toISOString().split('T')[0],
    };
  }
}

/**
 * 批量抓取所有 FRED 宏观经济指标（Core PCE, CPI, 失业率）
 * 
 * @param apiKey FRED API 密钥
 * @returns 成功的 MacroIndicator 数组
 */
export async function fetchAllFredData(apiKey: string): Promise<MacroIndicator[]> {
  if (!apiKey) {
    console.warn('[FRED] 未配置 FRED API Key，跳过批量抓取');
    return [];
  }

  const series = [
    { id: 'PCEPILFE', type: 'pce' as const },
    { id: 'CPIAUCSL', type: 'cpi' as const },
    { id: 'UNRATE', type: 'unemployment' as const },
  ];

  console.log('[FRED] 开始批量抓取所有 FRED 经济指标...');

  const results = await Promise.allSettled(
    series.map((s) => fetchFredData(apiKey, s.id))
  );

  const fulfilledResults = results
    .filter((r): r is PromiseFulfilledResult<MacroIndicator> => r.status === 'fulfilled')
    .map((r) => r.value);

  console.log(`[FRED] 批量抓取完成，成功获取 ${fulfilledResults.length}/${series.length} 个指标`);
  return fulfilledResults;
}
