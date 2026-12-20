import { Component } from 'react'
import ErrorState from '../ui/ErrorState'
import Card from '../ui/Card'

export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Card className="mx-auto my-8 max-w-lg">
        <ErrorState message="This view could not be displayed." onRetry={() => this.setState({ failed: false })} />
      </Card>
    )
  }
}
