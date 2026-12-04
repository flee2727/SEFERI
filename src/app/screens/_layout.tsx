import { Redirect } from 'expo-router';

// Legacy screens live here as source modules, not as public Expo Router routes.
export default function LegacyScreensLayout() {
  return <Redirect href="/" />;
}
