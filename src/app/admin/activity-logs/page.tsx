import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Input, Select } from "@/components/ui/form-controls";
import type { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const pageSize = 50;
const route = "/admin/activity-logs";
const actions: Record<string, string> = {
  LOGIN: "เข้าสู่ระบบ",
  LOGOUT: "ออกจากระบบ",
  ADMIN_VIEW: "เปิดหน้าหลังบ้าน",
  ADMIN_CREATE: "เพิ่มข้อมูล",
  ADMIN_UPDATE: "แก้ไขข้อมูล",
  ADMIN_DELETE: "ลบข้อมูล",
  LEADS_EXPORT: "ส่งออกรายชื่อผู้ลงทะเบียน",
  UPDATE_PROJECT_SHOWCASE: "แก้ไขจุดเด่นทำเลโครงการ",
  UPDATE_HOUSE_FLOORPLAN: "แก้ไขแปลนบ้าน",
};
const formatTime = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Bangkok",
});

export default async function ActivityLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  if (user.role !== "SUPER_ADMIN") notFound();

  const params = await searchParams;
  function value(key: string) {
    const item = params[key];
    return typeof item === "string" ? item.trim() : "";
  }
  const q = value("q").slice(0, 255);
  const action = value("action");
  const from = value("from");
  const to = value("to");
  const invalidRange =
    (from && !z.iso.date().safeParse(from).success) ||
    (to && !z.iso.date().safeParse(to).success) ||
    (from && to && from > to);
  const where: Prisma.ActivityLogWhereInput = {
    area: "ADMIN",
    ...(action && { action }),
    ...(q && {
      OR: [
        { user: { name: { contains: q } } },
        { user: { email: { contains: q } } },
        { project: { name_th: { contains: q } } },
        { ip_address: { contains: q } },
        { detail: { contains: q } },
        { path: { contains: q } },
      ],
    }),
    ...(!invalidRange &&
      (from || to) && {
        created_at: {
          ...(from && { gte: new Date(from + "T00:00:00+07:00") }),
          ...(to && { lt: new Date(Date.parse(to + "T00:00:00+07:00") + 86400000) }),
        },
      }),
  };
  // Keep links from the original cursor-based history usable.
  const before = value("before");
  if (before) {
    if (!/^[1-9]\d{0,19}$/.test(before) || BigInt(before) > BigInt("18446744073709551615")) notFound();
    where.id = { lt: BigInt(before) };
  }
  const total = invalidRange ? 0 : await prisma.activityLog.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const requested = Number(value("page"));
  const page = Number.isSafeInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1;
  const offset = (page - 1) * pageSize;
  function pageHref(number: number) {
    const query = new URLSearchParams();
    for (const [key, val] of Object.entries({ q, action, from, to, before })) if (val) query.set(key, val);
    query.set("page", String(number));
    return route + "?" + query.toString();
  }
  const logs =
    total === 0
      ? []
      : await prisma.activityLog.findMany({
          where,
          skip: offset,
          orderBy: { id: "desc" },
          take: pageSize,
          select: {
            id: true,
            created_at: true,
            action: true,
            detail: true,
            path: true,
            ip_address: true,
            user: { select: { name: true, email: true } },
            project: { select: { name_th: true } },
          },
        });
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold text-brand-primary">ประวัติการใช้งานหลังบ้าน</h1>
      <form
        action={route}
        method="get"
        key={JSON.stringify([q, action, from, to])}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2 xl:grid-cols-4"
      >
        <label>
          ค้นหาประวัติ
          <Input name="q" defaultValue={q} maxLength={255} placeholder="ชื่อ อีเมล โครงการ IP หรือรายละเอียด" />
        </label>
        <label>
          ประเภทกิจกรรม
          <Select name="action" defaultValue={action}>
            <option value="">ทุกกิจกรรม</option>
            {Object.entries(actions).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label>
          ตั้งแต่วันที่
          <Input type="date" name="from" defaultValue={from} />
        </label>
        <label>
          ถึงวันที่
          <Input type="date" name="to" defaultValue={to} />
        </label>
        <div className="flex items-center gap-4">
          <button className="rounded-lg bg-brand-primary px-4 py-2 text-white">กรองรายการ</button>
          <Link href={route} className="text-brand-primary">
            ล้างตัวกรอง
          </Link>
        </div>
        {invalidRange && (
          <p role="alert" className="text-red-700 sm:col-span-2">
            กรุณาตรวจสอบช่วงวันที่ โดยวันที่เริ่มต้นต้องอยู่ก่อนหรือเท่ากับวันที่สิ้นสุด
          </p>
        )}
      </form>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              {["วันเวลา (ไทย)", "ผู้ใช้งาน", "กิจกรรม", "โครงการ", "IP"].map((label) => (
                <th key={label} scope="col" className="p-3">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id.toString()} className="border-t border-slate-200 align-top">
                <td className="whitespace-nowrap p-3">{formatTime.format(log.created_at)}</td>
                <td className="p-3">
                  {log.user?.name ?? "ไม่ทราบผู้ใช้"}
                  <div className="text-xs text-slate-600">{log.user?.email}</div>
                </td>
                <td className="p-3">
                  {log.detail || log.action}
                  {!log.detail?.includes(log.path) && (
                    <div className="break-all text-xs text-slate-600">{log.path}</div>
                  )}
                </td>
                <td className="p-3">{log.project?.name_th ?? "—"}</td>
                <td className="p-3 font-mono">{log.ip_address ?? "—"}</td>
              </tr>
            ))}
            {!logs.length && (
              <tr>
                <td colSpan={5} className="p-6 text-center">
                  ไม่พบประวัติที่ตรงกับตัวกรอง
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <nav
        aria-label="แบ่งหน้าประวัติการใช้งาน"
        className="flex flex-wrap items-center gap-4 text-sm text-brand-primary"
      >
        <span className="text-slate-600">
          {total.toLocaleString("th-TH")} รายการ · หน้า {page} จาก {pages}
        </span>
        {page > 1 && <Link href={pageHref(page - 1)}>ก่อนหน้า</Link>}
        {Array.from(new Set([1, page - 1, page, page + 1, pages]))
          .filter((n) => n >= 1 && n <= pages)
          .sort((a, b) => a - b)
          .map((n) =>
            n === page ? (
              <span key={n} aria-current="page" className="rounded bg-brand-primary px-3 py-1 text-white">
                {n}
              </span>
            ) : (
              <Link key={n} aria-label={`หน้า ${n}`} href={pageHref(n)}>
                {n}
              </Link>
            ),
          )}
        {page < pages && <Link href={pageHref(page + 1)}>ถัดไป</Link>}
        {before && <Link href={route}>กลับไปรายการล่าสุด</Link>}
      </nav>
    </section>
  );
}
