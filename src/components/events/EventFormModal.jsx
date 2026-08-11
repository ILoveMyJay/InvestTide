import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

const CATEGORY_OPTIONS = [
  { value: 'capex', label: '科技 CapEx' },
  { value: 'fomc', label: '美联储/宏观' },
  { value: 'policy', label: '政策救市' },
  { value: 'liquidity', label: '资金/爆仓风险' },
  { value: 'ma', label: '跨界并购/收购' },
];

const IMPACT_OPTIONS = [
  { value: 'positive', label: '利好 (Positive)' },
  { value: 'negative', label: '利空 (Negative)' },
  { value: 'neutral', label: '中性 (Neutral)' },
];

const SCORE_OPTIONS = [1, 2, 3, 4, 5];

const SOURCE_LEVEL_OPTIONS = [
  { value: 'L1', label: 'L1 官方源' },
  { value: 'L2', label: 'L2 机构通讯社' },
];

const INITIAL_FORM = {
  title: '',
  time: '',
  date: '',
  category: 'capex',
  impact: 'neutral',
  score: 3,
  summary: '',
  transmissionLogic: '',
  relatedStocks: '',
  source: '',
  sourceLevel: 'L1',
  sourceUrl: '',
  linkVerified: false,
  benefitedSectors: '',
};

export function EventFormModal({ isOpen, onClose, onSave, editingEvent }) {
  const [form, setForm] = useState(INITIAL_FORM);

  useEffect(() => {
    if (editingEvent) {
      setForm({
        title: editingEvent.title || '',
        time: editingEvent.time || '',
        date: editingEvent.date || '',
        category: editingEvent.category || 'capex',
        impact: editingEvent.impact || 'neutral',
        score: editingEvent.score || 3,
        summary: editingEvent.summary || '',
        transmissionLogic: editingEvent.transmissionLogic || '',
        relatedStocks: Array.isArray(editingEvent.relatedStocks)
          ? editingEvent.relatedStocks.join(', ')
          : editingEvent.relatedStocks || '',
        source: editingEvent.source || '',
        sourceLevel: editingEvent.sourceLevel || 'L1',
        sourceUrl: editingEvent.sourceUrl || '',
        linkVerified: editingEvent.linkVerified === true || editingEvent.linkVerified === 1,
        benefitedSectors: Array.isArray(editingEvent.benefitedSectors)
          ? editingEvent.benefitedSectors.join(', ')
          : editingEvent.benefitedSectors || '',
      });
    } else {
      setForm(INITIAL_FORM);
    }
  }, [editingEvent, isOpen]);

  const handleChange = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      // Auto-fill date from time field
      if (field === 'time' && value) {
        const datePart = value.split(' ')[0];
        if (datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
          next.date = datePart;
        }
      }
      return next;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const eventData = {
      ...form,
      score: Number(form.score),
      relatedStocks: form.relatedStocks
        ? form.relatedStocks.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
      benefitedSectors: form.benefitedSectors
        ? form.benefitedSectors.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
      linkVerified: form.linkVerified ? 1 : 0,
    };
    onSave(eventData);
  };

  if (!isOpen) return null;

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-secondary/60 border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/60 transition-all';
  const labelClass = 'block text-xs font-semibold text-muted-foreground mb-1.5';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-card border border-border shadow-2xl shadow-black/30">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-card border-b border-border rounded-t-2xl">
          <h2 className="text-lg font-bold text-foreground">
            {editingEvent ? '编辑事件' : '添加新事件'}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            title="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Row 1: Title */}
          <div>
            <label className={labelClass}>标题</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => handleChange('title', e.target.value)}
              className={inputClass}
              placeholder="事件标题"
              required
            />
          </div>

          {/* Row 2: Time + Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>日期时间</label>
              <input
                type="text"
                value={form.time}
                onChange={(e) => handleChange('time', e.target.value)}
                className={inputClass}
                placeholder="2026-08-03 09:00"
                required
              />
            </div>
            <div>
              <label className={labelClass}>日期</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => handleChange('date', e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {/* Row 3: Category + Impact + Score */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>分类</label>
              <select
                value={form.category}
                onChange={(e) => handleChange('category', e.target.value)}
                className={inputClass}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>影响性质</label>
              <select
                value={form.impact}
                onChange={(e) => handleChange('impact', e.target.value)}
                className={inputClass}
              >
                {IMPACT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>影响评级</label>
              <select
                value={form.score}
                onChange={(e) => handleChange('score', e.target.value)}
                className={inputClass}
              >
                {SCORE_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    ★ {s}/5
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 4: Summary */}
          <div>
            <label className={labelClass}>摘要</label>
            <textarea
              value={form.summary}
              onChange={(e) => handleChange('summary', e.target.value)}
              className={`${inputClass} min-h-[80px] resize-y`}
              placeholder="事件摘要说明"
              rows={3}
            />
          </div>

          {/* Row 5: Transmission Logic */}
          <div>
            <label className={labelClass}>传导逻辑</label>
            <textarea
              value={form.transmissionLogic}
              onChange={(e) => handleChange('transmissionLogic', e.target.value)}
              className={`${inputClass} min-h-[80px] resize-y`}
              placeholder="对市场的传导路径与逻辑分析"
              rows={3}
            />
          </div>

          {/* Row 6: Related Stocks + Benefited Sectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>关联标的</label>
              <input
                type="text"
                value={form.relatedStocks}
                onChange={(e) => handleChange('relatedStocks', e.target.value)}
                className={inputClass}
                placeholder="MSFT, GOOG, META (逗号分隔)"
              />
            </div>
            <div>
              <label className={labelClass}>受益板块</label>
              <input
                type="text"
                value={form.benefitedSectors}
                onChange={(e) => handleChange('benefitedSectors', e.target.value)}
                className={inputClass}
                placeholder="AI, 云计算, 半导体 (逗号分隔)"
              />
            </div>
          </div>

          {/* Row 7: Source Name + Source Level */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>来源名称</label>
              <input
                type="text"
                value={form.source}
                onChange={(e) => handleChange('source', e.target.value)}
                className={inputClass}
                placeholder="如: 美联储官网, 华尔街见闻"
              />
            </div>
            <div>
              <label className={labelClass}>来源等级</label>
              <select
                value={form.sourceLevel}
                onChange={(e) => handleChange('sourceLevel', e.target.value)}
                className={inputClass}
              >
                {SOURCE_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 8: Source URL + Link Verified */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-end">
            <div>
              <label className={labelClass}>来源链接</label>
              <input
                type="url"
                value={form.sourceUrl}
                onChange={(e) => handleChange('sourceUrl', e.target.value)}
                className={inputClass}
                placeholder="https://..."
              />
            </div>
            <div className="flex items-center space-x-2 pb-0.5">
              <input
                type="checkbox"
                id="linkVerified"
                checked={form.linkVerified}
                onChange={(e) => handleChange('linkVerified', e.target.checked)}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/40 accent-primary"
              />
              <label htmlFor="linkVerified" className="text-xs font-semibold text-muted-foreground whitespace-nowrap cursor-pointer">
                已验证链接
              </label>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-muted-foreground bg-secondary border border-border hover:bg-secondary/80 hover:text-foreground transition-all"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl text-sm font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm shadow-primary/25 transition-all"
            >
              {editingEvent ? '保存修改' : '添加事件'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
