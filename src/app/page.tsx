import { redirect } from "next/navigation";
import { HOME } from "@/lib/auth/routes";

// The proxy sends guests from /inicio to /login.
export default function Root() {
  redirect(HOME);
}
