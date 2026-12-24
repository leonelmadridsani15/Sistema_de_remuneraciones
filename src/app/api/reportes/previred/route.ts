import { downloadPayrollReport } from "@/lib/reportes/download";

export async function GET(request: Request) {
  return downloadPayrollReport(request, "previred");
}
