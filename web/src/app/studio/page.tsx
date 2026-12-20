import { redirect } from "next/navigation";

// The studio is the home page now; keep old links working.
export default function StudioRedirect() {
  redirect("/");
}
