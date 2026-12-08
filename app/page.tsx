import { redirect } from "next/navigation";

// The whole app lives at /club; the bare domain goes straight there.
export default function Home() {
  redirect("/club");
}
