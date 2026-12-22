'use client';

import * as React from 'react';
import { AlertTriangle, Copy, RefreshCw } from 'lucide-react';

interface Props {
  areaName: string;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  componentStack: string;
}

export class CanvasErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, componentStack: '' };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    this.setState({ componentStack: info.componentStack ?? '' });
    if (typeof window !== 'undefined') {
      console.error(`[CanvasErrorBoundary:${this.props.areaName}]`, error, info.componentStack);
    }
  }

  private handleCopy = () => {
    const route = typeof window !== 'undefined' ? window.location.pathname : 'unknown';
    const payload = [
      `Area: ${this.props.areaName}`,
      `Route: ${route}`,
      `Time: ${new Date().toISOString()}`,
      `Error: ${this.state.error?.message ?? 'Unknown error'}`,
      this.state.componentStack ? `Stack:\n${this.state.componentStack}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    void navigator.clipboard?.writeText(payload).catch(() => undefined);
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl border border-red-500/30 bg-zinc-950/90 p-5 text-center text-xs text-zinc-200"
      >
        <AlertTriangle className="h-5 w-5 text-red-400" />
        <div className="space-y-1">
          <p className="font-semibold text-zinc-100">{this.props.areaName} encountered an error</p>
          <p className="max-w-sm text-zinc-400">
            {this.state.error?.message ?? 'Something went wrong while rendering this panel.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, error: null, componentStack: '' })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:border-white/30"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
          <button
            type="button"
            onClick={this.handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-transparent px-3 py-1.5 text-xs text-zinc-300 hover:border-white/30 hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy error details
          </button>
        </div>
      </div>
    );
  }
}
