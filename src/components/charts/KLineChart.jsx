import React, { useEffect, useRef, useState, useMemo } from 'react';
import { init, dispose, registerIndicator } from 'klinecharts';
import { getCompletedTD9Sequence } from '../../strategies/td9';
import { Activity, BarChart2, Layers } from 'lucide-react';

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
  const isHoveringRef = useRef(false);
  const isSpacePressedRef = useRef(false);

  // 指标配置状态 (主图指标: MA / EMA / BOLL / OFF, 副图指标: VOL / MACD / KDJ / RSI / DDX)
  const [mainIndicator, setMainIndicator] = useState('MA');
  const [subIndicators, setSubIndicators] = useState(['VOL', 'MACD']);
  const [isSpaceActive, setIsSpaceActive] = useState(false);

  // 检测数据源是否包含 DDX 大单净量数据 (个股有，大盘指数无)
  const hasDdeData = useMemo(() => {
    const list = Array.isArray(data) ? data : (data?.data || []);
    return list.some(item => Number(item.ddx || 0) !== 0);
  }, [data]);

  // 初始化 KLineChart (默认关闭自动滚轮缩放与随意拖拽，防止网页滚动被拦截)
  useEffect(() => {
    if (!chartRef.current) return;

    try {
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
              top: 0.12,    // 顶部预留 12% 安全空间，防止最高点与九转文字溢出
              bottom: 0.08, // 底部留出 8% 空间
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
            axisLine: { show: true, color: 'rgba(255, 255, 255, 0.1)' },
            tickLine: { show: true, color: 'rgba(255, 255, 255, 0.1)' },
            tickText: { color: '#94a3b8', fontSize: 11 },
          },
          yAxis: {
            axisLine: { show: true, color: 'rgba(255, 255, 255, 0.1)' },
            tickLine: { show: true, color: 'rgba(255, 255, 255, 0.1)' },
            tickText: { color: '#94a3b8', fontSize: 11 },
          },
        },
      });

      if (chart) {
        chartInstance.current = chart;
        chart.setOffsetRightDistance(45);
        // 允许缩放（由捕获阶段监听器按 Ctrl 键严格管控），默认锁死鼠标随意拖动画布
        chart.setZoomEnabled(true);
        chart.setScrollEnabled(false);
      }
    } catch (err) {
      console.warn('Failed to init KLineChart:', err);
    }

    // 1. 在捕获阶段 (capture: true) 拦截 wheel 事件
    const containerDom = chartRef.current;
    const handleWheelCapture = (e) => {
      if (e.ctrlKey || e.metaKey) {
        // 用户按住了 Ctrl / Cmd：阻止浏览器默认的网页全局放大缩小，允许事件下发至 klinecharts 执行 K 线图缩放
        e.preventDefault();
      } else {
        // 用户未按 Ctrl：立即阻断事件下发至 klinecharts (防止其内部 preventDefault)，使浏览器正常上下平滑滚动网页
        e.stopImmediatePropagation();
      }
    };

    if (containerDom) {
      containerDom.addEventListener('wheel', handleWheelCapture, { capture: true, passive: false });
    }

    // 2. 监听空格键 (Space)：按住空格键时开启画布鼠标拖拽平移
    const handleKeyDown = (e) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        if (isHoveringRef.current) {
          e.preventDefault(); // 防止网页因空格键下滚
        }
        if (!isSpacePressedRef.current) {
          isSpacePressedRef.current = true;
          setIsSpaceActive(true);
          if (chartInstance.current) {
            chartInstance.current.setScrollEnabled(true);
          }
        }
      }
    };

    const handleKeyUp = (e) => {
      if (e.code === 'Space') {
        isSpacePressedRef.current = false;
        setIsSpaceActive(false);
        if (chartInstance.current) {
          chartInstance.current.setScrollEnabled(false);
        }
      }
    };

    const handleWindowBlur = () => {
      isSpacePressedRef.current = false;
      setIsSpaceActive(false);
      if (chartInstance.current) {
        chartInstance.current.setScrollEnabled(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    // 监听容器尺寸动态变化，保证 100% 自适应防截断
    const resizeObserver = new ResizeObserver(() => {
      if (chartInstance.current && typeof chartInstance.current.resize === 'function') {
        chartInstance.current.resize();
      }
    });

    if (chartRef.current) {
      resizeObserver.observe(chartRef.current);
    }

    return () => {
      if (containerDom) {
        containerDom.removeEventListener('wheel', handleWheelCapture, { capture: true });
      }
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      resizeObserver.disconnect();
      if (chartRef.current) {
        try {
          dispose(chartRef.current);
        } catch (e) {}
      }
    };
  }, []);

  // 动态同步主图与副图指标
  useEffect(() => {
    const chart = chartInstance.current;
    if (!chart) return;

    try {
      // 1. 同步主图指标 (MA / EMA / BOLL)
      if (mainIndicator === 'OFF') {
        chart.removeIndicator('candle_pane');
      } else {
        chart.createIndicator(mainIndicator, false, { id: 'candle_pane' });
      }

      // 2. 清理副图指标后重新挂载
      ['pane_vol', 'pane_macd', 'pane_kdj', 'pane_rsi', 'pane_ddx'].forEach(id => {
        try {
          chart.removeIndicator(id);
        } catch (e) {}
      });

      // 动态挂载用户选中的副图指标
      subIndicators.forEach(ind => {
        const paneId = `pane_${ind.toLowerCase()}`;
        const paneHeight = ind === 'VOL' ? 80 : 85;
        chart.createIndicator(ind, false, {
          id: paneId,
          height: paneHeight,
          dragEnabled: true,
        });
      });

      chart.resize();
    } catch (err) {
      console.warn('Failed to sync indicators:', err);
    }
  }, [mainIndicator, subIndicators]);

  // 切换副图指标
  const toggleSubIndicator = (ind) => {
    setSubIndicators(prev => {
      if (prev.includes(ind)) {
        if (prev.length === 1) return prev; // 至少保留 1 个副图
        return prev.filter(item => item !== ind);
      } else {
        if (prev.length >= 3) {
          // 最多同时开启 3 个副图，防止压扁主图
          return [...prev.slice(1), ind];
        }
        return [...prev, ind];
      }
    });
  };

  // 更新数据与 TD9 神奇九转标注，并自动滚至最新实时走势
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

      // 自动滚动到最新实时 K 线位置，确保右侧最新走势完全呈现
      requestAnimationFrame(() => {
        if (chartInstance.current && typeof chartInstance.current.scrollToRealTime === 'function') {
          chartInstance.current.scrollToRealTime();
        }
      });

      // 清理旧 Overlay
      if (typeof chart.removeOverlay === 'function') {
        chart.removeOverlay();
      }

      // 仅当触发完整9转时，优化呈现 TD9 标注 (历史买卖点全量呈现，近期序列呈现1~9)
      if (typeof chart.createOverlay === 'function') {
        const completedSeq = getCompletedTD9Sequence(data);
        const dataLength = data.length;

        completedSeq.forEach(item => {
          const ts = item.date ? new Date(item.date).getTime() : 0;
          if (ts > 0 && item.price) {
            const isNine = item.count === 9;
            // 对于历史较远的数据，仅标注关键 9 转买卖点，避免上千个微标记阻塞渲染
            const itemIdx = list.findIndex(k => k.date === item.date);
            const isRecent = itemIdx >= 0 && (dataLength - itemIdx) <= 150;

            if (isNine || isRecent) {
              const text = isNine ? (item.type === 'BUY' ? '9转买' : '9转卖') : `${item.count}`;
              const color = item.type === 'BUY' ? (isNine ? '#e53e3e' : '#fc8181') : (isNine ? '#38a169' : '#68d391');

              const targetVal = item.type === 'SELL' 
                ? Number(item.price) * 0.99 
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

  const subIndicatorOptions = [
    { id: 'VOL', label: 'VOL 成交量' },
    { id: 'MACD', label: 'MACD' },
    { id: 'KDJ', label: 'KDJ' },
    { id: 'RSI', label: 'RSI' },
    ...(hasDdeData ? [{ id: 'DDX', label: 'DDX 大单净量' }] : []),
  ];

  return (
    <div className="w-full relative rounded-xl overflow-hidden bg-card border border-border flex flex-col">
      {/* 顶部指标控制栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-secondary/30 border-b border-border/40 text-xs">
        {/* 主图指标选择 */}
        <div className="flex items-center space-x-1.5">
          <span className="text-[11px] text-muted-foreground font-medium flex items-center gap-1">
            <Layers className="w-3 h-3" /> 主图:
          </span>
          {['MA', 'EMA', 'BOLL', 'OFF'].map(ind => (
            <button
              key={ind}
              onClick={() => setMainIndicator(ind)}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                mainIndicator === ind
                  ? 'bg-primary/20 text-primary border border-primary/40'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
              }`}
            >
              {ind === 'OFF' ? '关闭' : ind}
            </button>
          ))}
        </div>

        {/* 副图指标多选/切换 */}
        <div className="flex items-center space-x-1.5">
          <span className="text-[11px] text-muted-foreground font-medium flex items-center gap-1">
            <Activity className="w-3 h-3" /> 副图:
          </span>
          {subIndicatorOptions.map(opt => {
            const active = subIndicators.includes(opt.id);
            return (
              <button
                key={opt.id}
                onClick={() => toggleSubIndicator(opt.id)}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                  active
                    ? 'bg-accent/20 text-accent-foreground border border-accent/40 shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* 快捷键交互操作提示 */}
        <div className="flex items-center space-x-1.5 text-[10px] text-muted-foreground font-mono bg-secondary/80 px-2.5 py-0.5 rounded-full border border-border/60">
          <span>Ctrl + 滚轮缩放</span>
          <span className="text-muted-foreground/50">·</span>
          <span className={isSpaceActive ? 'text-emerald-400 font-bold animate-pulse' : ''}>
            {isSpaceActive ? '✋ 空格按住中: 可拖拽平移' : '按住 空格 拖拽'}
          </span>
        </div>
      </div>

      {/* 图表 Canvas 渲染容器 */}
      <div 
        className={`w-full relative flex-1 transition-all ${isSpaceActive ? 'cursor-grab active:cursor-grabbing' : ''}`}
        onMouseEnter={() => { isHoveringRef.current = true; }}
        onMouseLeave={() => { isHoveringRef.current = false; }}
      >
        <div ref={chartRef} style={{ width: '100%', height: `${height}px` }} />
      </div>
    </div>
  );
}
