import { redirect } from "next/navigation";

export default function HodStartProjectWindowPage() {
  redirect("/hod/projects?new=1");
}
