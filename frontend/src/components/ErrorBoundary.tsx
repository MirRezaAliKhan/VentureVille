import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface Props {
  children: ReactNode
  fallbackTitle?: string
  resetKey?: string
}

interface State {
  error: Error | null
  resetKey?: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey }
    }
    return null
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('VentureVille UI error', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="card crash-card" role="alert">
        <AlertTriangle />
        <h3>{this.props.fallbackTitle ?? 'This section hit an unexpected problem.'}</h3>
        <p>Your saved data is safe. Try reloading this view; if it keeps happening, refresh the page.</p>
        <div className="crash-actions">
          <button type="button" className="button primary" onClick={() => this.setState({ error: null })}>
            <RotateCcw /> Try again
          </button>
          <button type="button" className="button ghost" onClick={() => window.location.reload()}>
            Refresh page
          </button>
        </div>
      </div>
    )
  }
}
