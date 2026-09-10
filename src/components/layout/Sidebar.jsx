import React from 'react';
import { NavLink } from 'react-router-dom';
import { TrendingUp, Star, Zap, Globe, Sun, Moon, LogOut, ShieldCheck } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

export function Sidebar({ user, onLogout }) {
  const { theme, toggleTheme } = useTheme();

  const navItems = [
    { to: '/', label: '大盘总览', icon: TrendingUp },
    { to: '/events', label: '重大事件', icon: Globe },
    { to: '/watchlist', label: '自选股', icon: Star },
    { to: '/signals', label: '策略信号', icon: Zap },
  ];


  return (
    <aside className="w-60 h-screen fixed left-0 top-0 bg-card border-r border-border flex flex-col justify-between z-30 select-none">
      <div>
        {/* Logo 区域 */}
        <div className="h-16 flex items-center px-6 border-b border-border/50">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center mr-3 text-primary">
            <TrendingUp className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight text-foreground flex items-center gap-1.5">
              <span>InvestTide</span>
              <span className="text-xs px-1.5 py-0.2 rounded bg-primary/10 text-primary font-normal">观潮</span>
            </h1>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Macro & Quant Terminal</p>
          </div>
        </div>

        {/* 导航菜单 */}
        <nav className="p-3 space-y-1 mt-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/25 font-semibold'
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary/70'
                  }`
                }
              >
                <Icon className="w-4 h-4 mr-3" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* 底部功能栏 */}
      <div className="p-4 border-t border-border/50 space-y-3">
        {/* 用户登录状态与登录/退出切换 */}
        <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-secondary/50">
          <div className="flex items-center space-x-2">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
              user ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'
            }`}>
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-foreground">
              {user ? (user.username || 'admin') : '访客体验'}
            </span>
          </div>
          {user ? (
            onLogout && (
              <button
                onClick={onLogout}
                className="p-1 rounded-md text-muted-foreground hover:text-stock-up hover:bg-stock-up/10 transition-colors"
                title="退出登录"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )
          ) : (
            <NavLink
              to="/login"
              className="text-[11px] px-2 py-0.5 rounded bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity"
            >
              登录
            </NavLink>
          )}
        </div>

        {/* 深浅色切换按钮 */}
        <button
          onClick={toggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium bg-secondary/70 hover:bg-secondary text-foreground transition-colors"
        >
          <span className="flex items-center">
            {theme === 'dark' ? <Moon className="w-3.5 h-3.5 mr-2 text-primary" /> : <Sun className="w-3.5 h-3.5 mr-2 text-amber-500" />}
            {theme === 'dark' ? '深色模式' : '浅色模式'}
          </span>
          <span className="text-[10px] text-muted-foreground uppercase">{theme}</span>
        </button>

        {/* 数据来源说明 */}
        <div className="px-2 pt-1 text-[11px] text-muted-foreground/70 leading-snug">
          数据来源：东方财富 API<br />
          托管部署：Cloudflare Pages
        </div>
      </div>
    </aside>
  );
}
