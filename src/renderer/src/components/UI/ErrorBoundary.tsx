import React from 'react'

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-10 text-red-500 max-h-screen overflow-auto bg-surface m-4 rounded-xl border border-red-900">
          <h1 className="text-xl font-bold">Crash Render</h1>
          <pre className="text-xs mt-2 whitespace-pre-wrap">
            {this.state.error.stack || String(this.state.error)}
          </pre>
        </div>
      )
    }
    return this.props.children
  }
}
