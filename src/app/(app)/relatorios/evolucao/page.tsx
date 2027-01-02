import { ReportsContent, type ReportSearchParams } from "@/components/ReportsContent";

export const metadata = { title: "Evolução · Rachar" };
export const dynamic = "force-dynamic";

export default function Page({
  searchParams,
}: {
  searchParams: ReportSearchParams;
}) {
  return <ReportsContent view="evolucao" searchParams={searchParams} />;
}
