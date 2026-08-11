import React from 'react';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export function Layout({ children, user, onLogout, lastUpdated }) {
  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* 左侧固定侧边栏 (240px) */}
      <Sidebar user={user} onLogout={onLogout} />

      {/* 右侧主区域 */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* 顶部固定栏 */}
        <TopBar lastUpdated={lastUpdated} />

        {/* 主内容独立滚动区 */}
        <main className="flex-1 pl-64 pt-20 pr-6 pb-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
