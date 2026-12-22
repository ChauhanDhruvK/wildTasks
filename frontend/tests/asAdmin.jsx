import { AuthContext } from '../src/context/AuthContext'

const user = { userId: '10000000-0000-4000-8000-000000000001', type: 'admin', email: 'admin@example.com' }

export default function asAdmin(Component) {
  return function AuthenticatedFixture(props) {
    return <AuthContext.Provider value={{ user }}><Component {...props} /></AuthContext.Provider>
  }
}
