import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Uncaught Component Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-center bg-card border border-border rounded-xl space-y-4 max-w-lg mx-auto my-12 shadow-lg">
          <div className="w-12 h-12 rounded-full bg-stock-up/10 text-stock-up flex items-center justify-center mx-auto text-xl font-bold">
            !
          </div>
          <h3 className="text-lg font-bold text-foreground">组件渲染遇到异常</h3>
          <p className="text-xs text-muted-foreground font-mono bg-secondary/50 p-3 rounded-lg overflow-x-auto text-left">
            {this.state.error?.toString()}
          </p>
          <button
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
            className="px-5 py-2 bg-primary text-primary-foreground text-xs font-bold rounded-xl hover:opacity-90 transition-opacity"
          >
            刷新页面
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
