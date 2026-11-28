import { Redirect } from "expo-router";

// Phase 1 has no auth, so every launch starts at onboarding.
export default function Index() {
  return <Redirect href="/welcome" />;
}
