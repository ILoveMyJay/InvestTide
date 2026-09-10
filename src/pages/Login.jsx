import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, Lock, User, KeyRound, ArrowLeft } from 'lucide-react';

export function Login({ onSuccess }) {
  const navigate = useNavigate();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        if (onSuccess) onSuccess(json);
        navigate('/');
      } else {
        setError(json.error || '登录失败，请检查账号密码');
      }
    } catch (err) {
      setError('网络连接超时');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm p-8 space-y-6 shadow-2xl">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto text-primary">
            <TrendingUp className="w-6 h-6 stroke-[2.5]" />
          </div>
          <h2 className="text-xl font-bold text-foreground tracking-tight">InvestTide 观潮 登录</h2>
          <p className="text-xs text-muted-foreground">管理员身份认证 (默认: admin / admin123)</p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-stock-up/10 border border-stock-up/20 text-xs text-stock-up text-center font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground block">账号</label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-secondary text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground block">密码</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-secondary text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs hover:opacity-90 transition-opacity flex items-center justify-center"
          >
            <Lock className="w-3.5 h-3.5 mr-2" />
            {loading ? '验证中...' : '进入平台'}
          </button>
        </form>

        <div className="text-center pt-1">
          <button
            onClick={() => navigate('/')}
            className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center transition-colors"
          >
            <ArrowLeft className="w-3 h-3 mr-1" />
            以访客身份浏览大盘与事件
          </button>
        </div>
      </div>
    </div>
  );
}
