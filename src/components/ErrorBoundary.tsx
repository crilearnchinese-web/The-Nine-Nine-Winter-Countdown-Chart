import React from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while rendering the scroll.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Winter Solstice Plum Scroll runtime error:', error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-[100dvh] w-full items-center justify-center bg-[#18120E] px-6 text-[#F4EFE6]">
          <div className="w-full max-w-md rounded-xl border border-[#D4B888]/30 bg-[#1E1612] p-7 text-center shadow-2xl">
            <h1 className="font-serif-sc text-2xl font-semibold text-[#F6F0E4]">
              Unable to Display Scroll
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#D8CCB8]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#B92B27] px-5 py-2.5 text-sm font-semibold text-[#FAF5EC] transition-colors hover:bg-[#C83228] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reload Game</span>
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
