import { Redirect } from "expo-router";
import { useSession } from "@/lib/session";

// Wait for the saved session to load, then go straight to chats or to sign-in.
export default function Index() {
  const { ready, me } = useSession();
  if (!ready) return null;
  return <Redirect href={me ? "/chats" : "/welcome"} />;
}
