import { Redirect } from 'expo-router';

// No authenticated mobile session exists yet. Never mount private children.
export default function PrivateLayout() {
  return <Redirect href="/" />;
}
