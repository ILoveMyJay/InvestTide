import React from 'react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { Activity } from 'lucide-react';

export function ImpactRadarChart({ eventTitle, radarScores }) {
  if (!radarScores) {
    return (
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">六维资产影响热力雷达</h3>
              <p className="text-[11px] text-muted-foreground truncate max-w-[240px]" title={eventTitle || '全景综合冲击矩阵'}>
                {eventTitle ? `当前选中: ${eventTitle}` : '全景综合事件冲击波雷达'}
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
            极坐标冲击力
          </span>
        </div>
        <div className="p-6 text-center text-xs text-muted-foreground">
          暂无六维资产影响雷达数据
        </div>
      </div>
    );
  }

  const scores = radarScores;

  const chartData = [
    { subject: '美股科技', score: scores.usTech || 0, fullMark: 100 },
    { subject: 'A股/港股', score: scores.chinaEquities || 0, fullMark: 100 },
    { subject: '半导体/AI算力', score: scores.semisAI || 0, fullMark: 100 },
    { subject: '美债与利率', score: scores.bondsRates || 0, fullMark: 100 },
    { subject: '新兴市场/韩股', score: scores.emergingMkts || 0, fullMark: 100 },
    { subject: '市场风险偏好', score: scores.sentiment || 0, fullMark: 100 },
  ];

  const maxItem = chartData.reduce((max, item) => (item.score > max.score ? item : max), chartData[0]);
  const bondsItem = chartData.find(item => item.subject === '美债与利率');
  const emergingItem = chartData.find(item => item.subject === '新兴市场/韩股');

  return (
    <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-border/50 pb-3">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">六维资产影响热力雷达</h3>
            <p className="text-[11px] text-muted-foreground truncate max-w-[240px]" title={eventTitle || '全景综合冲击矩阵'}>
              {eventTitle ? `当前选中: ${eventTitle}` : '全景综合事件冲击波雷达'}
            </p>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
          极坐标冲击力
        </span>
      </div>

      <div className="h-64 w-full relative">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="75%" data={chartData}>
            <PolarGrid stroke="#888888" strokeOpacity={0.25} />
            <PolarAngleAxis dataKey="subject" tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: '600' }} />
            <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#888888" strokeOpacity={0.2} fontSize={10} />
            <Tooltip
              contentStyle={{
                backgroundColor: 'rgba(15, 23, 42, 0.95)',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.15)',
                color: '#fff',
                fontSize: '12px',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)'
              }}
              formatter={(value) => [`冲击指数: ${value} / 100`, '受力强度']}
            />
            <Radar
              name="冲击力度"
              dataKey="score"
              stroke="#6366f1"
              fill="#6366f1"
              fillOpacity={0.45}
              strokeWidth={2}
              dot={{ r: 3, fill: '#818cf8', strokeWidth: 1 }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      {/* 雷达六维极值指标说明 (动态派生) */}
      <div className="grid grid-cols-3 gap-2 pt-1 border-t border-border/40 text-[11px]">
        <div className="bg-secondary/40 p-2 rounded-lg text-center">
          <span className="text-muted-foreground block text-[10px]">最高受力维:</span>
          <span className="font-bold text-primary">
            {maxItem ? `${maxItem.subject} (${maxItem.score})` : '—'}
          </span>
        </div>
        <div className="bg-secondary/40 p-2 rounded-lg text-center">
          <span className="text-muted-foreground block text-[10px]">避险/利率:</span>
          <span className="font-bold text-stock-up">
            {bondsItem ? `美债与利率 (${bondsItem.score})` : '—'}
          </span>
        </div>
        <div className="bg-secondary/40 p-2 rounded-lg text-center">
          <span className="text-muted-foreground block text-[10px]">外资风向:</span>
          <span className="font-bold text-emerald-400">
            {emergingItem ? `新兴市场 (${emergingItem.score})` : '—'}
          </span>
        </div>
      </div>
    </div>
  );
}
