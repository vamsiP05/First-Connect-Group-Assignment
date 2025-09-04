import { Component, ReactNode } from "react";

export class ErrorBoundary extends Component<{ fallback?: ReactNode; name?: string }, { error?: any }> {
  state: { error?: any } = {};
  static getDerivedStateFromError(error: any) { return { error }; }
  componentDidCatch(error: any, info: any) { console.error("ErrorBoundary", this.props.name, error, info); }
  render() {
    if (this.state.error) {
      return this.props.fallback ?? (
        <div className="p-4 border rounded-md bg-destructive/10 text-destructive">
          <div className="font-semibold">Component crashed{this.props.name ? `: ${this.props.name}` : ""}</div>
          <pre className="whitespace-pre-wrap text-xs mt-2">{String(this.state.error?.message || this.state.error)}</pre>
        </div>
      );
    }
    return this.props.children as any;
  }
}
