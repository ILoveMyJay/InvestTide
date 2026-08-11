import React, { useEffect, useRef } from 'react';
import { init, dispose, registerIndicator } from 'klinecharts';
import { getCompletedTD9Sequence } from '../../strategies/td9';

// 注册 DDX 大单净量自定义指标 (红涨 #e53e3e / 绿跌 #38a169)
registerIndicator({
  name: 'DDX',
  shortName: 'DDX',
  calcParams: [],
  figures: [
    {
      key: 'ddx',
      title: 'DDX: ',
      type: 'bar',
      baseValue: 0,
      styles: (data) => {
        const val = data.current?.indicatorData?.ddx ?? data.current?.kLineData?.ddx ?? 0;
        return {
          color: val >= 0 ? '#e53e3e' : '#38a169',
        };
      },
    },
  ],
  calc: (kLineDataList) => {
    return kLineDataList.map((kLineData) => ({
      ddx: Number(kLineData.ddx || 0),
    }));
  },
});

export function KLineChart({ data = [], period = '101', signals = [], height = 600 }) {
  const chartRef = useRef(null);
  const chartInstance = useRef(null);

  useEffect(() => {
    if (!chartRef.current) return;

    try {
      // 初始化 KLineChart，配置 600px 大空间高容限无网格模式
      const chart = init(chartRef.current, {
        styles: {
          grid: {
            show: false,
            horizontal: { show: false },
            vertical: { show: false },
          },
          candle: {
            type: 'candle_solid',
            margin: {
              top: 0.22,    // 留出 22% 顶部安全留白，彻底解决九转角标与极值高点被上方信息覆盖或截断的问题
              bottom: 0.1,  // 底部留出 10% 留白
            },
            bar: {
              upColor: '#e53e3e',       // 红涨 (阳线)
              downColor: '#38a169',     // 绿跌 (阴线)
              noChangeColor: '#a0aec0',
              upBorderColor: '#e53e3e',
              downBorderColor: '#38a169',
              noChangeBorderColor: '#a0aec0',
              upWickColor: '#e53e3e',
              downWickColor: '#38a169',
              noChangeWickColor: '#a0aec0',
            },
          },
          xAxis: {
            axisLine: { show: true, color: 'rgba(255, 255, 255, 0.08)' },
            tickLine: { show: true, color: 'rgba(255, 255, 255, 0.08)' },
            tickText: { color: '#71717a', fontSize: 11 },
          },
          yAxis: {
            axisLine: { show: true, color: 'rgba(255, 255, 255, 0.08)' },
            tickLine: { show: true, color: 'rgba(255, 255, 255, 0.08)' },
            tickText: { color: '#71717a', fontSize: 11 },
          },
        },
      });

      if (chart && typeof chart.setStyles === 'function') {
        chart.setStyles({
          grid: {
            show: false,
            horizontal: { show: false },
            vertical: { show: false },
          },
        });
      }

      chartInstance.current = chart;

      if (chart && typeof chart.createIndicator === 'function') {
        // 添加主图 MA 均线
        chart.createIndicator('MA', true, { id: 'candle_pane' });
        // 添加副图 成交量 VOL
        chart.createIndicator('VOL', false, { height: 90 });
        // 添加副图 DDX 大单净量 (自动与 K 线时间轴对齐)
        chart.createIndicator('DDX', false, { height: 100 });
        // 添加副图 MACD
        chart.createIndicator('MACD', false, { height: 110 });
      }
    } catch (err) {
      console.warn('Failed to init KLineChart:', err);
    }

    return () => {
      if (chartRef.current) {
        try {
          dispose(chartRef.current);
        } catch (e) {}
      }
    };
  }, []);

  // 更新数据与 1..9 序列，优化顶部/底部边距偏移防剪切
  useEffect(() => {
    const chart = chartInstance.current;
    const list = Array.isArray(data) ? data : (data?.data || []);
    if (!chart || !list || list.length === 0) return;

    try {
      // 格式化为 klinecharts 标准数据格式
      const formatted = list.map(item => ({
        timestamp: item.timestamp || (item.date ? new Date(item.date).getTime() : Date.now()),
        open: Number(item.open || 0),
        high: Number(item.high || 0),
        low: Number(item.low || 0),
        close: Number(item.close || 0),
        volume: Number(item.volume || 0),
        turnover: Number(item.amount || 0),
        ddx: Number(item.ddx || 0),
        ddy: Number(item.ddy || 0),
        ddz: Number(item.ddz || 0),
      }));

      if (typeof chart.applyNewData === 'function') {
        chart.applyNewData(formatted);
      }

      // 清理原 Overlay
      if (typeof chart.removeOverlay === 'function') {
        chart.removeOverlay();
      }

      // 仅当触发完整9转时，才在先前的9根柱体上呈现 1 2 3 4 5 6 7 8 9
      if (typeof chart.createOverlay === 'function') {
        const completedSeq = getCompletedTD9Sequence(data);
        completedSeq.forEach(item => {
          const ts = item.date ? new Date(item.date).getTime() : 0;
          if (ts > 0 && item.price) {
            const isNine = item.count === 9;
            const text = isNine ? (item.type === 'BUY' ? '9转买' : '9转卖') : `${item.count}`;
            const color = item.type === 'BUY' ? (isNine ? '#e53e3e' : '#fc8181') : (isNine ? '#38a169' : '#68d391');

            // 卖出结构(顶部)微调点位价格比最高点低 1.5%，防止顶部溢出裁剪
            // 买入结构(底部)微调点位价格比最低点高 1.0%，防止底部溢出
            const targetVal = item.type === 'SELL' 
              ? Number(item.price) * 0.985 
              : Number(item.price) * 1.01;

            chart.createOverlay({
              name: 'simpleAnnotation',
              extendData: text,
              points: [{ timestamp: ts, value: targetVal }],
              styles: {
                color: color,
              },
            });
          }
        });
      }
    } catch (err) {
      console.warn('Failed to update KLineChart data/overlays:', err);
    }
  }, [data]);

  // 当高度 height 发生动态调整时，触发图表 resize
  useEffect(() => {
    const chart = chartInstance.current;
    if (chart && typeof chart.resize === 'function') {
      try {
        chart.resize();
      } catch (e) {}
    }
  }, [height]);

  return (
    <div className="w-full relative rounded-xl overflow-hidden bg-card border border-border">
      <div ref={chartRef} style={{ width: '100%', height: `${height}px` }} />
    </div>
  );
}
