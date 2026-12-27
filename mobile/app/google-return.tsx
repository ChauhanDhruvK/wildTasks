// Only an in-progress system browser session can validate the returned state.
import { Redirect } from 'expo-router';
export default function GoogleReturn() {
  return <Redirect href="/login" />;
}
