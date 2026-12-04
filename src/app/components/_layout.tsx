import { Redirect } from 'expo-router';

// UI components are source modules, not directly navigable screens.
export default function InternalComponentsLayout() {
  return <Redirect href="/" />;
}
