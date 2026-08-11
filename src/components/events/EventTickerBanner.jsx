import React, { useState, useEffect } from 'react';
import { Flame, Zap, ArrowRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchMarketEvents } from '../../services/api';

export function EventTickerBanner() {
  const [events, setEvents] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadData = async (isMounted = true) => {
    try {
      // 并行拉取：静态重大事件 + 实时快讯
      const [evtRes, flashRes] = await Promise.all([
        fetchMarketEvents().catch(() => null),
        fetch('/api/flash-news').then(r => r.ok ? r.json() : null).catch(() => null),
      ]);

      if (!isMounted) return;

      const staticEvents = (evtRes?.events || [])
        .filter(e => e.score >= 4)
        .map(e => ({
          id: e.id,
          title: e.title,
          time: e.time,
          impact: e.impact,
          score: e.score,
          sourceUrl: e.sourceUrl,
          source: 'events',
        }));

      // 从实时快讯中取最新 3 条重要性 >= 2 的
      const flashEvents = (flashRes?.data || [])
        .filter(f => f.importance >= 2)
        .slice(0, 3)
        .map(f => ({
          id: f.id,
          title: f.title || f.content,
          time: f.timeDisplay,
          impact: f.impact || 'neutral',
          score: f.importance,
          sourceUrl: f.sourceUrl,
          source: f.source,
          sourceLabel: f.sourceLabel,
        }));

      const merged = [...flashEvents, ...staticEvents].slice(0, 8);
      if (merged.length > 0) setEvents(merged);
    } catch (err) {
      console.warn('Failed to load ticker events', err);
    } finally {
      if (isMounted) setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    loadData(isMounted);

    // 每 90 秒自动刷新跑马灯
    const refreshInterval = setInterval(() => {
      if (isMounted) loadData(isMounted);
    }, 90000);

    return () => {
      isMounted = false;
      clearInterval(refreshInterval);
    };
  }, []);

  // 事件轮播切换
  useEffect(() => {
    if (events.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % events.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [events]);

  // Loading skeleton
  if (loading) {
    return (
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-primary/5 via-card to-secondary/30 border border-border/50 p-3.5 animate-pulse">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded-xl bg-secondary/60 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3 bg-secondary/60 rounded w-1/3" />
            <div className="h-3 bg-secondary/40 rounded w-2/3" />
          </div>
        </div>
      </div>
    );
  }

  // Hide banner if no events
  if (!visible || events.length === 0) return null;

  const currentEvent = events[currentIndex] || events[0];

  const getImpactBadge = (impact) => {
    switch (impact) {
      case 'positive':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-stock-up/15 text-stock-up border border-stock-up/30">重大利好</span>;
      case 'negative':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-stock-down/15 text-stock-down border border-stock-down/30">重大利空</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary/15 text-primary border border-primary/30">核心事件</span>;
    }
  };

  return (
    <div className="relative mb-6 rounded-2xl bg-gradient-to-r from-primary/10 via-card to-secondary/60 border border-primary/20 p-3.5 shadow-lg shadow-primary/5 backdrop-blur-md overflow-hidden transition-all duration-300">
      {/* 背景微妙光效 */}
      <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-primary/10 rounded-full blur-2xl pointer-events-none" />

      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-primary/20 flex items-center justify-center shrink-0 text-primary animate-pulse">
            <Flame className="w-4 h-4 fill-primary/30" />
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <span className="text-xs font-bold text-foreground tracking-tight flex items-center">
              <Zap className="w-3.5 h-3.5 mr-1 text-amber-500 fill-amber-500/20" />
              全球宏观急报
            </span>
            {getImpactBadge(currentEvent.impact)}
          </div>

          <div className="h-3.5 w-px bg-border/60 shrink-0 hidden sm:block" />

          {/* 内容容器 - link to /events page instead of sourceUrl */}
          <div className="min-w-0 flex-1">
            <Link
              to="/events"
              className="text-xs font-medium text-foreground truncate hover:text-primary transition-colors flex items-center"
              title="点击查看全景事件解析"
            >
              <span className="text-muted-foreground mr-1 text-[11px] font-mono">
                [{currentEvent.time ? (currentEvent.time.split(' ')[1] || currentEvent.time) : '今日'}]
              </span>
              <span className="truncate">{currentEvent.title}</span>
            </Link>
          </div>
        </div>

        <div className="flex items-center space-x-3 shrink-0 ml-4">
          <Link
            to="/events"
            className="flex items-center text-xs font-semibold text-primary hover:underline hover:text-primary/80 transition-colors"
          >
            全景解析
            <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </Link>
          <button
            onClick={() => setVisible(false)}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            title="关闭跑马灯"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
