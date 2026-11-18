import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Dashboard from "../Dashboard";
export const metadata = {
  title: "Lead distribution · Master workspace",
  robots: { index: false, follow: false },
};
export default async function Page() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.APP_ENV !== "isolated" ||
    !process.env.ROUTING_FIXTURE_DATABASE ||
    (await headers()).get("host") !== "127.0.0.1:38181"
  )
    notFound();
  return <Dashboard fixtures />;
}
