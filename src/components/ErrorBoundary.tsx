import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-[#0b0608] text-[#f4e8d6] flex items-center justify-center p-6">
          <div className="max-w-lg rounded-3xl border border-amber-500/30 bg-[#170c10] p-8 text-center shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">
              Shri Shri Buri Kali Mata
            </p>
            <h1 className="mt-3 text-2xl font-bold text-white">
              ওয়েবসাইট লোড করতে সাময়িক সমস্যা হয়েছে
            </h1>
            <p className="mt-2 text-sm text-amber-100/75">
              অনুগ্রহ করে পুনরায় লোড করুন। সমস্যা বজায় থাকলে অ্যাডমিনের সঙ্গে যোগাযোগ করুন।
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-700"
            >
              পুনরায় লোড করুন (Reload)
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
