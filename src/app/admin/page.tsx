import Link from "next/link";
import { DashboardBarChart, DashboardLineChart } from "@/components/dashboard-charts";
import { DashboardExport } from "@/components/dashboard-export";
import { DashboardPeriodFilter } from "@/components/dashboard-period-filter";
import { formatNumber } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { chartColors } from "@/lib/chart-style";
import { getAnalyticsSources } from "@/lib/ga4-report";

type Metric = { label: string; value: string; note: string; tone: string };

async function dashboardData(startDate: Date, endDate: Date, annual: boolean) {
  try {
    const periodWhere = { created_at: { gte: startDate, lt: endDate } };
    const publicVisitWhere = { ...periodWhere, area: "PUBLIC", action: "PAGE_VISIT" };
    const publicDurationWhere = { ...periodWhere, area: "PUBLIC", action: "PAGE_DURATION" };
    const [leads, views, average, leadHistory, viewGroups, durationGroups, demographicLeads] = await Promise.all([
      prisma.lead.count({ where: periodWhere }),
      prisma.activityLog.count({ where: publicVisitWhere }),
      prisma.activityLog.aggregate({
        _avg: { duration_seconds: true },
        where: { ...publicDurationWhere, duration_seconds: { gt: 0 } },
      }),
      prisma.lead.findMany({ where: periodWhere, select: { created_at: true } }),
      prisma.activityLog.groupBy({
        by: ["project_id"],
        _count: { id: true },
        where: publicVisitWhere,
        orderBy: { _count: { id: "desc" } },
        take: 5,
      }),
      prisma.activityLog.groupBy({
        by: ["project_id"],
        _avg: { duration_seconds: true },
        where: { ...publicDurationWhere, duration_seconds: { gt: 0 } },
        orderBy: { _avg: { duration_seconds: "desc" } },
        take: 5,
      }),
      prisma.lead.findMany({ where: periodWhere, select: { age_range: true, occupation: true, budget: true } }),
    ]);
    const projectNames = await prisma.project.findMany({
      where: {
        id: {
          in: [...viewGroups, ...durationGroups].flatMap((group) => (group.project_id ? [group.project_id] : [])),
        },
      },
      select: { id: true, name_th: true },
    });
    const names = new Map(projectNames.map((project) => [project.id, project.name_th]));
    const periodDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / 86_400_000));
    const weeklyLeads = Array.from(
      { length: annual ? 12 : 4 },
      (_, index) =>
        leadHistory.filter((lead) => {
          if (annual)
            return lead.created_at.getFullYear() === startDate.getFullYear() && lead.created_at.getMonth() === index;
          const day = Math.floor((lead.created_at.getTime() - startDate.getTime()) / 86_400_000);
          return Math.min(3, Math.floor((day / periodDays) * 4)) === index;
        }).length,
    );
    const compactName = (projectId: string | null) =>
      projectId ? (names.get(projectId) ?? "โครงการ") : "เว็บไซต์กลาง";
    const distribution = (values: Array<string | null>) => {
      const totals = new Map<string, number>();
      for (const value of values) {
        if (!value?.trim()) continue;
        totals.set(value, (totals.get(value) ?? 0) + 1);
      }
      const total = [...totals.values()].reduce((sum, value) => sum + value, 0);
      return [...totals.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([label, value]) => ({ label, value, percent: total ? Math.round((value / total) * 100) : 0 }));
    };
    return {
      leads,
      views,
      seconds: Math.round(average._avg.duration_seconds ?? 0),
      weeklyLeads,
      viewsByProject: viewGroups.map((group) => ({ name: compactName(group.project_id), total: group._count.id })),
      durationByProject: durationGroups.map((group) => ({
        name: compactName(group.project_id),
        seconds: Math.round(group._avg.duration_seconds ?? 0),
      })),
      demographics: {
        ages: distribution(demographicLeads.map((lead) => lead.age_range)),
        occupations: distribution(demographicLeads.map((lead) => lead.occupation)),
        budgets: distribution(demographicLeads.map((lead) => lead.budget)),
      },
    };
  } catch {
    return {
      leads: 0,
      views: 0,
      seconds: 0,
      weeklyLeads: Array(annual ? 12 : 4).fill(0) as number[],
      viewsByProject: [] as Array<{ name: string; total: number }>,
      durationByProject: [] as Array<{ name: string; seconds: number }>,
      demographics: {
        ages: [] as Array<{ label: string; value: number; percent: number }>,
        occupations: [] as Array<{ label: string; value: number; percent: number }>,
        budgets: [] as Array<{ label: string; value: number; percent: number }>,
      },
    };
  }
}

function duration(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
function ChartShell({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-admin-card">
      <h2 className="flex items-center gap-2 text-sm font-extrabold text-brand-primary">
        <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-xs text-brand-primary">
          <i className={`fa-solid ${icon}`} aria-hidden="true" />
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>;
}) {
  const user = await requireUser();
  if (user.role === "MARKETING") {
    if (user.projectIds[0]) redirect(`/admin/project/${user.projectIds[0]}/dashboard`);
    return (
      <p className="rounded-xl bg-white p-6 text-brand-text">
        ยังไม่มีโครงการที่ได้รับมอบหมาย กรุณาติดต่อ Super Admin เพื่อกำหนดสิทธิ์โครงการ
      </p>
    );
  }
  const query = await searchParams;
  const now = new Date();
  const requestedMonth = Number(query.month);
  const requestedYear = Number(query.year);
  const selectedYear =
    Number.isInteger(requestedYear) && requestedYear >= 2020 && requestedYear <= now.getFullYear()
      ? requestedYear
      : now.getFullYear();
  const selectedMonth =
    query.month === "all"
      ? "all"
      : Number.isInteger(requestedMonth) && requestedMonth >= 1 && requestedMonth <= 12
        ? Math.min(requestedMonth, selectedYear === now.getFullYear() ? now.getMonth() + 1 : 12)
        : now.getMonth() + 1;
  const annual = selectedMonth === "all";
  const periodStart = new Date(selectedYear, annual ? 0 : selectedMonth - 1, 1);
  const periodEnd = annual ? new Date(selectedYear + 1, 0, 1) : new Date(selectedYear, selectedMonth, 1);
  const data = await dashboardData(periodStart, periodEnd, annual);
  const analytics = await getAnalyticsSources(selectedYear, selectedMonth);
  const thaiMonths = [
    "มกราคม",
    "กุมภาพันธ์",
    "มีนาคม",
    "เมษายน",
    "พฤษภาคม",
    "มิถุนายน",
    "กรกฎาคม",
    "สิงหาคม",
    "กันยายน",
    "ตุลาคม",
    "พฤศจิกายน",
    "ธันวาคม",
  ];
  const years = Array.from({ length: 4 }, (_, index) => now.getFullYear() - index);
  const periodLabel = annual
    ? `ทั้งปี ${selectedYear + 543}`
    : `${thaiMonths[selectedMonth - 1]} ${selectedYear + 543}`;
  const leadLabels = data.weeklyLeads.map((_, index) => (annual ? thaiMonths[index] : `สัปดาห์ ${index + 1}`));
  const metrics: Metric[] = [
    { label: "จำนวนการเข้าชมเว็บรวม", value: formatNumber(data.views), note: "ครั้ง", tone: "text-brand-primary" },
    { label: "ข้อมูลเฉลี่ยเวลาเข้าชม", value: duration(data.seconds), note: "นาที:วินาที", tone: "text-brand-primary" },
    { label: "จำนวนผู้ลงทะเบียน", value: formatNumber(data.leads), note: "รายชื่อ", tone: "text-emerald-700" },
  ];
  const demographicPanels: Array<{
    title: string;
    rows: Array<{ label: string; value: number; percent: number }>;
  }> = [
    { title: "ช่วงอายุผู้ใช้งาน", rows: data.demographics.ages },
    { title: "อาชีพผู้ใช้งาน", rows: data.demographics.occupations },
    { title: "งบประมาณรวม", rows: data.demographics.budgets },
  ];
  return (
    <>
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">
            ภาพรวมโครงการ · {periodLabel}
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-800">Dashboard MD</h1>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <DashboardPeriodFilter
            month={selectedMonth}
            year={selectedYear}
            months={thaiMonths}
            years={years}
            currentMonth={now.getMonth() + 1}
            currentYear={now.getFullYear()}
          />
          <DashboardExport
            title="Dashboard MD"
            periodLabel={`ภาพรวมโครงการ · ${periodLabel}`}
            fileStem={`mida-dashboard-md-${selectedYear}-${String(selectedMonth).padStart(2, "0")}`}
            metrics={metrics.map((metric) => ({ label: metric.label, value: metric.value, unit: metric.note }))}
            sections={[
              {
                title: annual ? "จำนวนการลงทะเบียนรายเดือน" : "จำนวนการลงทะเบียนรายสัปดาห์",
                rows: data.weeklyLeads.map((value, index) => ({ label: leadLabels[index], value })),
              },
              {
                title: "ยอดเข้าชมตามโครงการ",
                rows: data.viewsByProject.map((row) => ({ label: row.name, value: row.total })),
              },
              {
                title: "เวลาเข้าชมเฉลี่ยตามโครงการ",
                rows: data.durationByProject.map((row) => ({ label: row.name, value: row.seconds, detail: "วินาที" })),
              },
              {
                title: "ข้อมูลเชิงลึก Demographics",
                rows: demographicPanels.flatMap((panel) =>
                  panel.rows.map((row) => ({
                    label: `${panel.title}: ${row.label}`,
                    value: row.value,
                    detail: `${row.percent}%`,
                  })),
                ),
              },
            ]}
          />
          <Link
            href="/api/admin/leads?format=csv"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-brand-accent px-4 text-sm font-extrabold text-brand-primary shadow-sm transition duration-200 hover:-translate-y-0.5 hover:brightness-105 hover:shadow-md"
          >
            <span className="grid size-7 place-items-center rounded-lg bg-white/55">
              <i className="fa-solid fa-file-arrow-down" aria-hidden="true" />
            </span>
            สร้างรายงาน Leads
          </Link>
        </div>
      </header>
      <div className="mt-6 space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {metrics.map((metric) => (
            <section
              key={metric.label}
              className="relative overflow-hidden rounded-2xl border border-brand-primary/15 bg-linear-to-br from-brand-soft via-white to-brand-accent-soft/55 p-5 shadow-admin-highlight"
            >
              <span className="absolute -right-5 -top-7 size-24 rounded-full bg-brand-accent/15" aria-hidden="true" />
              <p className="border-l-4 border-brand-accent pl-2 text-xs font-bold uppercase tracking-wide text-brand-primary">
                {metric.label}
              </p>
              <p className={`mt-2 text-2xl font-bold ${metric.tone}`}>
                {metric.value} <span className="text-xs font-normal text-slate-500">{metric.note}</span>
              </p>
            </section>
          ))}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <ChartShell title={`จำนวนการลงทะเบียน · ${periodLabel}`} icon="fa-chart-line">
            <div className="mt-4 rounded-xl bg-brand-muted p-3">
              <DashboardLineChart labels={leadLabels} values={data.weeklyLeads} label="ยอดลงทะเบียน" />
            </div>
          </ChartShell>
          <ChartShell title="ยอดเข้าชมตามโครงการ" icon="fa-chart-column">
            <div className="mt-4 rounded-xl bg-brand-muted p-3">
              <DashboardBarChart
                labels={data.viewsByProject.map((row) => row.name)}
                values={data.viewsByProject.map((row) => row.total)}
                label="ยอดผู้เข้าชม"
              />
            </div>
          </ChartShell>
          <ChartShell title="เวลาเข้าชมเฉลี่ยตามโครงการ" icon="fa-clock-rotate-left">
            <div className="mt-4 rounded-xl bg-brand-muted p-3">
              <DashboardBarChart
                labels={data.durationByProject.map((row) => row.name)}
                values={data.durationByProject.map((row) => row.seconds)}
                label="วินาทีเฉลี่ย"
                color={chartColors.gold}
              />
            </div>
          </ChartShell>
          <section className="rounded-2xl border border-brand-primary/15 bg-brand-primary p-5 text-white shadow-admin-feature">
            <p className="border-l-4 border-brand-accent pl-2 text-xs font-bold uppercase tracking-wide text-white">
              ช่องทางที่ผู้เข้าชมมาจาก
            </p>
            {analytics.status === "ready" ? (
              analytics.sources.length ? (
                <ul className="mt-4 space-y-2 text-sm">
                  {analytics.sources.map((source) => (
                    <li key={source.label} className="flex justify-between gap-2">
                      <span className="min-w-0 break-all">{source.label}</span>
                      <span className="shrink-0 tabular-nums">{formatNumber(source.value)} เซสชัน</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-xs text-white/70">ไม่มีข้อมูลในช่วงเวลาที่เลือก</p>
              )
            ) : (
              <p className="mt-4 text-xs text-white/70">
                {analytics.status === "unconfigured"
                  ? "ยังไม่ได้ตั้งค่าการเชื่อมต่อ GA4"
                  : "ไม่สามารถดึงข้อมูล GA4 ได้ กรุณาตรวจสอบการตั้งค่าและสิทธิ์"}
              </p>
            )}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-admin-card md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-brand-primary">
                <span className="grid size-8 place-items-center rounded-lg bg-brand-soft">
                  <i className="fa-solid fa-users-viewfinder text-xs" />
                </span>
                ข้อมูลเชิงลึก Demographics
              </h2>
              <span className="rounded-full bg-brand-accent-soft px-3 py-1 text-[0.65rem] font-bold text-brand-primary">
                อิงจากแบบฟอร์มลงทะเบียน
              </span>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-3">
              {demographicPanels.map(({ title, rows }) => (
                <div key={title} className="rounded-xl bg-brand-muted p-4">
                  <p className="text-xs font-bold text-brand-primary">{title}</p>
                  {rows.length ? (
                    <div className="mt-3 space-y-2">
                      {rows.map((row) => (
                        <p key={row.label} className="flex justify-between text-xs text-slate-600">
                          <span className="truncate pr-2">{row.label}</span>
                          <b className="text-brand-primary">{row.percent}%</b>
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-slate-400">ยังไม่มีข้อมูลเพียงพอ</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
