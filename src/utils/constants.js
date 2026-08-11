// 指数 secid 映射表（经过真实API验证）
export const INDEX_MAP = {
  '000001': { code: '000001', secid: '1.000001', name: '上证指数', market: 'SH' },
  '399001': { code: '399001', secid: '0.399001', name: '深证成指', market: 'SZ' },
  '399006': { code: '399006', secid: '0.399006', name: '创业板指', market: 'SZ' },
  '000688': { code: '000688', secid: '1.000688', name: '科创50',   market: 'SH' },
  'N225':   { code: 'N225',   secid: '100.N225', name: '日经225',  market: 'GLOBAL' },
  'KS11':   { code: 'KS11',   secid: '100.KS11', name: '韩国KOSPI', market: 'GLOBAL' },
  'HSI':    { code: 'HSI',    secid: '100.HSI',  name: '恒生指数',  market: 'HK' },
  'NDX':    { code: 'NDX',    secid: '100.NDX',  name: '纳斯达克',  market: 'US' }, // 注意: 100.NDX 已替代 100.IXIC
};

export const INDEX_KEYS = ['000001', '399001', '399006', '000688', 'N225', 'KS11', 'HSI', 'NDX'];

// 将通用股票代码转换为 secid 格式 (如 600519 -> 1.600519, 000001 -> 0.000001)
export function getSecId(code) {
  if (!code) return '';
  if (code.includes('.')) return code; // 已经是 secid 格式
  
  // 外围指数直接查表
  if (INDEX_MAP[code]) return INDEX_MAP[code].secid;
  
  // 6开头的股票/指数为沪市(1), 0/3开头为深市(0), 8/4开头为北交所(0)
  if (code.startsWith('6') || code.startsWith('9') || code.startsWith('000688')) {
    return `1.${code}`;
  }
  return `0.${code}`;
}

// 获取股票干净代码
export function getCleanCode(secidOrCode) {
  if (!secidOrCode) return '';
  if (secidOrCode.includes('.')) {
    return secidOrCode.split('.')[1];
  }
  return secidOrCode;
}
