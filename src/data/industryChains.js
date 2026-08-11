// 静态产业链图谱拓扑数据 (~20 个主要行业)
export const INDUSTRY_CHAINS = {
  '半导体': {
    upstream: [
      { name: '硅片/晶圆', code: '600703', role: '三安光电' },
      { name: '光刻胶/化学品', code: '300346', role: '南大光电' },
      { name: '半导体设备', code: '002371', role: '北方华创' },
    ],
    midstream: [
      { name: 'Flash/NOR 存储芯片', code: '603986', role: '兆易创新' },
      { name: '芯片设计 (Fabless)', code: '603501', role: '韦尔股份' },
      { name: '晶圆代工 (Foundry)', code: '688981', role: '中芯国际' },
      { name: '封装测试 (OSAT)', code: '600584', role: '长电科技' },
    ],
    downstream: [
      { name: '消费电子/手机', code: '002475', role: '立讯精密' },
      { name: '汽车电子/新能源车', code: '002594', role: '比亚迪' },
      { name: 'AI服务器/算力', code: '601138', role: '工业富联' },
    ],
  },
  '新能源车': {
    upstream: [
      { name: '锂矿/钴锂原料', code: '002466', role: '天齐锂业' },
      { name: '正负极材料', code: '300073', role: '当升科技' },
      { name: '隔膜/电解液', code: '002812', role: '恩捷股份' },
    ],
    midstream: [
      { name: '动力电池', code: '300750', role: '宁德时代' },
      { name: '电机电控', code: '002284', role: '亚太股份' },
      { name: '热管理系统', code: '002050', role: '三花智控' },
    ],
    downstream: [
      { name: '整车制造', code: '002594', role: '比亚迪' },
      { name: '充电桩/换电', code: '300001', role: '特锐德' },
      { name: '智能驾驶系统', code: '002920', role: '德赛西威' },
    ],
  },
  '白酒': {
    upstream: [
      { name: '酿酒高粱/农产品', code: '600598', role: '北大荒' },
      { name: '玻璃瓶/包装材料', code: '600529', role: '山东药玻' },
    ],
    midstream: [
      { name: '高端酱香白酒', code: '600519', role: '贵州茅台' },
      { name: '浓香型白酒', code: '000858', role: '五粮液' },
      { name: '清香型白酒', code: '600809', role: '山西汾酒' },
    ],
    downstream: [
      { name: '经销商/电商渠道', code: '002329', role: '皇氏集团' },
      { name: '高端餐饮/商务消费', code: '600754', role: '锦江酒店' },
    ],
  },
  '光伏设备': {
    upstream: [
      { name: '多晶硅/硅料', code: '600438', role: '通威股份' },
      { name: '光伏玻璃', code: '601865', role: '福莱特' },
    ],
    midstream: [
      { name: '硅片/电池片', code: '601012', role: '隆基绿能' },
      { name: '光伏逆变器', code: '300274', role: '阳光电源' },
    ],
    downstream: [
      { name: '光伏电站运营', code: '600905', role: '三峡能源' },
      { name: '储能系统集成', code: '300750', role: '宁德时代' },
    ],
  },
  '医药生物': {
    upstream: [
      { name: 'CXO 医药研发服务', code: '603259', role: '药明康德' },
      { name: '化学原料药', code: '002001', role: '新和成' },
    ],
    midstream: [
      { name: '创新药/生物药', code: '600276', role: '恒瑞医药' },
      { name: '医疗器械/设备', code: '300760', role: '迈瑞医疗' },
    ],
    downstream: [
      { name: '医药商业/连锁药店', code: '603939', role: '益丰药房' },
      { name: '医疗服务/医院', code: '300015', role: '爱尔眼科' },
    ],
  },
};

// 严谨健壮的产业链获取函数 (防止类型非字符串导致的致命崩溃)
export function getIndustryChain(industryName) {
  if (!industryName || typeof industryName !== 'string') {
    return INDUSTRY_CHAINS['半导体'];
  }

  for (const key in INDUSTRY_CHAINS) {
    if (industryName.includes(key) || key.includes(industryName)) {
      return INDUSTRY_CHAINS[key];
    }
  }

  // 默认兜底返回半导体产业链
  return INDUSTRY_CHAINS['半导体'];
}
