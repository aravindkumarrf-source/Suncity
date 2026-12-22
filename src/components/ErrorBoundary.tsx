import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0F14] text-[#F1F5F9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#121821] border border-white/10 rounded-lg p-6 space-y-4">
            <h1 className="font-display text-3xl font-bold tracking-tight">Something went wrong</h1>
            <p className="text-sm text-[#9AA7B8] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
