import type { FuturesPosition } from '../types';

const BASE_URL = 'https://datacenter-web.eastmoney.com/api/data/v1/get';

/** 监控的股指期货合约品种代码 */
const CONTRACT_VARIETIES = ['IF', 'IC', 'IH', 'IM'] as const;

const HEADERS: HeadersInit = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Referer: 'https://data.eastmoney.com/',
  Accept: 'application/json',
};

interface EastmoneyDataResponse {
  result?: {
    data?: Array<{
      TRADE_DATE: string;
      CONTRACT_CODE: string;
      MEMBER_NAME: string;
      LONG_VOLUME: number;
      SHORT_VOLUME: number;
      LONG_CHANGE: number;
      SHORT_CHANGE: number;
    }>;
  };
  success?: boolean;
}

/**
 * 从东方财富数据中心获取中信期货的期货持仓数据
 *
 * 查询 IF/IC/IH/IM 主力合约的多空持仓及变动
 * 注意：仅在交易日 15:30 后调用（由 index.ts 控制时机）
 */
export async function fetchEastmoneyFutures(): Promise<FuturesPosition[]> {
  const allPositions: FuturesPosition[] = [];

  for (const variety of CONTRACT_VARIETIES) {
    try {
      const url = new URL(BASE_URL);
      url.searchParams.set('reportName', 'RPT_FUTURES_POS_RANK');
      url.searchParams.set('columns', 'ALL');
      url.searchParams.set('pageSize', '5');
      url.searchParams.set('pageNumber', '1');
      url.searchParams.set('sortColumns', 'TRADE_DATE');
      url.searchParams.set('sortTypes', '-1');
      url.searchParams.set(
        'filter',
        `(MEMBER_NAME="中信期货")(VARIETY_CODE="${variety}")`,
      );

      const resp = await fetch(url.toString(), { headers: HEADERS });

      if (!resp.ok) {
        console.warn(
          `[eastmoney-futures] ${variety} 请求失败: ${resp.status}`,
        );
        continue;
      }

      const json = (await resp.json()) as EastmoneyDataResponse;
      const data = json?.result?.data;

      if (!Array.isArray(data) || data.length === 0) {
        console.warn(`[eastmoney-futures] ${variety} 无数据`);
        continue;
      }

      // 取最新一条（已按日期降序排列）
      const latest = data[0];

      allPositions.push({
        tradeDate: latest.TRADE_DATE.slice(0, 10),
        contractCode: latest.CONTRACT_CODE,
        memberName: latest.MEMBER_NAME,
        longVolume: latest.LONG_VOLUME,
        shortVolume: latest.SHORT_VOLUME,
        netPosition: latest.LONG_VOLUME - latest.SHORT_VOLUME,
        longChange: latest.LONG_CHANGE,
        shortChange: latest.SHORT_CHANGE,
      });
    } catch (err) {
      console.error(`[eastmoney-futures] ${variety} 异常:`, err);
    }
  }

  console.log(
    `[eastmoney-futures] 获取到 ${allPositions.length} 个合约持仓数据`,
  );
  return allPositions;
}
