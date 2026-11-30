import bcrypt from "bcryptjs";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { InputFormatError, parseNumericInput, type NumericField } from "@/lib/input-format";
import type { LeadStatus, NewsCategory, Prisma, ProjectStatus } from "@/generated/prisma/client";
import { isPropertyType, projectPropertyTypes } from "@/lib/property-types";
import { recordAdminActivity } from "@/lib/admin-activity";
import { isUserRole } from "@/lib/user-roles";
import { getSession, type SessionUser } from "@/lib/auth";
import { canAccessProject, canAccessRecord, projectScope, projectContentScope } from "@/lib/project-access";
import { prisma } from "@/lib/prisma";

const resources = ["projects", "house-types", "facilities", "promotions", "news", "leads", "content", "users"] as const;
type Resource = (typeof resources)[number];
type RouteContext = { params: Promise<{ resource: string }> };
const idSchema = z.string().uuid();
const projectTagOptions = ["โครงการแนะนำ", "โครงการล่าสุด", "พร้อมเข้าอยู่ได้ทันที"] as const;
const resourceLabels: Record<Resource, string> = {
  projects: "โครงการ",
  "house-types": "แบบบ้าน",
  facilities: "สิ่งอำนวยความสะดวก",
  promotions: "โปรโมชั่น",
  news: "ข่าวสาร",
  leads: "รายชื่อผู้สนใจ",
  content: "เนื้อหาส่วนกลาง",
  users: "ผู้ใช้งาน",
};

function apiError(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}
async function assignedProjectIds(body: Record<string, unknown>): Promise<string[] | null> {
  if (body.role === "SUPER_ADMIN") return [];
  const parsed = z.array(idSchema).min(1).safeParse(body.project_ids);
  if (!parsed.success) return null;
  const ids = [...new Set(parsed.data)];
  const count = await prisma.project.count({ where: { id: { in: ids } } });
  return count === ids.length ? ids : null;
}
function isResource(value: string): value is Resource {
  return resources.includes(value as Resource);
}
function value(body: Record<string, unknown>, key: string) {
  return String(body[key] ?? "").trim();
}
function nullable(body: Record<string, unknown>, key: string) {
  return value(body, key) || null;
}
function numberValue(body: Record<string, unknown>, key: NumericField) {
  return parseNumericInput(body[key], key);
}
const houseTourUrlSchema = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]);
function houseTourUrl(raw: unknown) {
  const parsed = houseTourUrlSchema.safeParse(typeof raw === "string" ? raw.trim() : (raw ?? ""));
  if (!parsed.success) throw new InputFormatError("กรุณากรอกลิงก์ภาพ 360 องศาที่ขึ้นต้นด้วย https:// หรือ http://");
  return parsed.data || null;
}
const userEmailSchema = z.string().trim().max(190).email();
function boolValue(body: Record<string, unknown>, key: string) {
  return body[key] === true || body[key] === "true" || body[key] === 1;
}
function tagValue(body: Record<string, unknown>) {
  const submittedTags = Array.isArray(body.tags)
    ? body.tags.map(String)
    : value(body, "tags")
        .split(",")
        .map((tag) => tag.trim());
  const uniqueTags = new Set(submittedTags);
  return projectTagOptions.filter((tag) => uniqueTags.has(tag));
}
function dateValue(body: Record<string, unknown>, key: string) {
  const raw = value(body, key);
  return raw ? new Date(raw) : null;
}
function projectTypeFields(body: Record<string, unknown>) {
  if (!("property_types" in body) && isPropertyType(body.property_type)) return { property_type: body.property_type };
  const types = body.property_types;
  if (!Array.isArray(types) || !types.length || !types.every(isPropertyType))
    throw new InputFormatError("กรุณาเลือกประเภทโครงการอย่างน้อย 1 ประเภทจากรายการ");
  const [primary, ...additional] = new Set(types);
  return { property_type: primary, additional_property_types: additional };
}
function projectAddress(body: Record<string, unknown>) {
  const province = value(body, "province");
  const district = value(body, "district");
  const subdistrict = "subdistrict" in body ? value(body, "subdistrict") || null : undefined;
  return province && district ? { province, district, subdistrict } : null;
}

function auditDetail(resource: Resource, verb: string, body: Record<string, unknown>, id: string) {
  const title =
    resource === "projects"
      ? value(body, "name_th")
      : resource === "house-types" || resource === "facilities"
        ? value(body, "name")
        : resource === "promotions" || resource === "news"
          ? value(body, "title")
          : resource === "content"
            ? value(body, "content_key")
            : "";
  return `${verb}${resourceLabels[resource]}${title ? `: ${title}` : ` (${id})`}`;
}

/**
 * Stores a readable, non-sensitive snapshot for audit purposes. In particular,
 * user passwords and password hashes are never included in activity logs.
 */
async function auditPayload(resource: Resource, id: string): Promise<Prisma.InputJsonObject | null> {
  let row: unknown;
  switch (resource) {
    case "projects":
      row = await prisma.project.findUnique({
        where: { id },
        select: {
          id: true,
          slug: true,
          name_th: true,
          name_en: true,
          location: true,
          location_en: true,
          province: true,
          district: true,
          subdistrict: true,
          latitude: true,
          longitude: true,
          property_type: true,
          additional_property_types: true,
          starting_price: true,
          status: true,
          is_featured: true,
          is_new: true,
          tags: true,
          description: true,
          description_en: true,
        },
      });
      break;
    case "house-types":
      row = await prisma.houseType.findUnique({
        where: { id },
        select: {
          id: true,
          project_id: true,
          name: true,
          name_en: true,
          description: true,
          description_en: true,
          bedrooms: true,
          bathrooms: true,
          tour_360_url: true,
          usable_area_sqm: true,
          starting_price: true,
        },
      });
      break;
    case "facilities":
      row = await prisma.facility.findUnique({
        where: { id },
        select: {
          id: true,
          project_id: true,
          name: true,
          name_en: true,
          description: true,
          description_en: true,
          sort_order: true,
        },
      });
      break;
    case "promotions":
      row = await prisma.promotion.findUnique({
        where: { id },
        select: {
          id: true,
          project_id: true,
          title: true,
          title_en: true,
          body: true,
          body_en: true,
          starts_at: true,
          ends_at: true,
          is_published: true,
        },
      });
      break;
    case "news":
      row = await prisma.newsItem.findUnique({
        where: { id },
        select: {
          id: true,
          project_id: true,
          category: true,
          title: true,
          title_en: true,
          body: true,
          body_en: true,
          published_at: true,
          is_published: true,
        },
      });
      break;
    case "leads":
      row = await prisma.lead.findUnique({ where: { id }, select: { id: true, project_id: true, status: true } });
      break;
    case "content":
      row = await prisma.siteContent.findUnique({
        where: { id },
        select: { id: true, content_key: true, title: true, title_en: true, body: true, body_en: true },
      });
      break;
    case "users":
      row = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          is_active: true,
          projects: { select: { project_id: true }, orderBy: { project_id: "asc" } },
        },
      });
      break;
  }
  if (!row) return null;
  return JSON.parse(
    JSON.stringify(row, (_key, value) => (typeof value === "bigint" ? value.toString() : value)),
  ) as Prisma.InputJsonObject;
}

async function auditProjectId(resource: Resource, id: string, body: Record<string, unknown>) {
  if (resource === "projects") return id;
  const submittedProjectId = nullable(body, "project_id");
  if (submittedProjectId) return submittedProjectId;
  switch (resource) {
    case "house-types":
      return (await prisma.houseType.findUnique({ where: { id }, select: { project_id: true } }))?.project_id ?? null;
    case "facilities":
      return (await prisma.facility.findUnique({ where: { id }, select: { project_id: true } }))?.project_id ?? null;
    case "promotions":
      return (await prisma.promotion.findUnique({ where: { id }, select: { project_id: true } }))?.project_id ?? null;
    case "news":
      return (await prisma.newsItem.findUnique({ where: { id }, select: { project_id: true } }))?.project_id ?? null;
    case "leads":
      return (await prisma.lead.findUnique({ where: { id }, select: { project_id: true } }))?.project_id ?? null;
    default:
      return null;
  }
}

async function authorise(resource: string) {
  if (!isResource(resource)) return { error: apiError("ไม่พบทรัพยากรที่ร้องขอ", 404) };
  const user = await getSession();
  if (!user) return { error: apiError("กรุณาเข้าสู่ระบบด้วยสิทธิ์ผู้ดูแล", 401) };
  if ((resource === "users" || resource === "content") && user.role !== "SUPER_ADMIN")
    return { error: apiError("เฉพาะ Super Admin เท่านั้น", 403) };
  return { user, resource };
}

async function projectOptions(user: SessionUser) {
  const projects = await prisma.project.findMany({
    where: { ...projectScope(user) },
    select: { id: true, name_th: true },
    orderBy: { name_th: "asc" },
  });
  return projects;
}

async function listLeads(user: SessionUser) {
  const rows = await prisma.lead.findMany({
    where: projectContentScope(user),
    include: { project: { select: { name_th: true } } },
    orderBy: { created_at: "desc" },
  });
  return { rows: rows.map(({ project, ...row }) => ({ ...row, project_name: project?.name_th ?? null })) };
}

async function list(resource: Resource, user: SessionUser) {
  switch (resource) {
    case "projects": {
      const projects = await prisma.project.findMany({ where: projectScope(user), orderBy: { updated_at: "desc" } });
      return {
        rows: projects.map(({ additional_property_types, ...row }) => ({
          ...row,
          property_types: projectPropertyTypes(row.property_type, additional_property_types),
        })),
      };
    }
    case "house-types": {
      const rows = await prisma.houseType.findMany({
        where: projectContentScope(user),
        include: { project: { select: { name_th: true } } },
        orderBy: [{ project: { name_th: "asc" } }, { name: "asc" }],
      });
      return {
        rows: rows.map(({ project, ...row }) => ({ ...row, project_name: project.name_th })),
        projectOptions: await projectOptions(user),
      };
    }
    case "facilities": {
      const rows = await prisma.facility.findMany({
        where: projectContentScope(user),
        include: { project: { select: { name_th: true } } },
        orderBy: [{ project: { name_th: "asc" } }, { sort_order: "asc" }],
      });
      return {
        rows: rows.map(({ project, ...row }) => ({ ...row, project_name: project.name_th })),
        projectOptions: await projectOptions(user),
      };
    }
    case "promotions": {
      const rows = await prisma.promotion.findMany({
        where: projectContentScope(user),
        include: { project: { select: { name_th: true } } },
        orderBy: { created_at: "desc" },
      });
      const mediaCounts = await prisma.mediaAsset.groupBy({
        by: ["entity_id"],
        where: { entity_type: "promotions", entity_id: { in: rows.map((row) => row.id) }, media_kind: "gallery" },
        _count: { _all: true },
      });
      const countById = new Map(mediaCounts.map((item) => [item.entity_id, item._count._all]));
      return {
        rows: rows.map(({ project, ...row }) => ({
          ...row,
          project_name: project?.name_th ?? null,
          media_count: countById.get(row.id) ?? 0,
        })),
        projectOptions: await projectOptions(user),
      };
    }
    case "news": {
      const rows = await prisma.newsItem.findMany({
        where: projectContentScope(user),
        include: { project: { select: { name_th: true } } },
        orderBy: { published_at: "desc" },
      });
      const mediaCounts = await prisma.mediaAsset.groupBy({
        by: ["entity_id"],
        where: { entity_type: "news", entity_id: { in: rows.map((row) => row.id) }, media_kind: "gallery" },
        _count: { _all: true },
      });
      const countById = new Map(mediaCounts.map((item) => [item.entity_id, item._count._all]));
      return {
        rows: rows.map(({ project, ...row }) => ({
          ...row,
          project_name: project?.name_th ?? null,
          media_count: countById.get(row.id) ?? 0,
        })),
        projectOptions: await projectOptions(user),
      };
    }
    case "leads":
      return listLeads(user);
    case "content":
      return { rows: await prisma.siteContent.findMany({ orderBy: { content_key: "asc" } }) };
    case "users": {
      const users = await prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          is_active: true,
          created_at: true,
          updated_at: true,
          projects: { select: { project_id: true, project: { select: { name_th: true } } } },
        },
        orderBy: { created_at: "desc" },
      });
      return {
        projectOptions: await projectOptions(user),
        rows: users.map((row) => ({ ...row, is_current_user: row.id === user.id })),
      };
    }
  }
}

function csvEscape(input: unknown) {
  return `"${String(input ?? "").replaceAll('"', '""')}"`;
}

function xmlEscape(input: unknown) {
  return String(input ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function exportDate(input: unknown) {
  if (!input) return "";
  const date = new Date(String(input));
  return Number.isNaN(date.valueOf()) ? String(input) : date.toISOString().slice(0, 10);
}

function exportTime(input: unknown) {
  if (!input) return "";
  const date = new Date(String(input));
  return Number.isNaN(date.valueOf()) ? String(input).slice(0, 5) : date.toISOString().slice(11, 16);
}

const leadExportHeader = [
  "ชื่อ-นามสกุล",
  "เบอร์โทรศัพท์",
  "ช่วงอายุ",
  "อาชีพ",
  "จังหวัด",
  "เขต / อำเภอ",
  "งบประมาณ",
  "วันที่สะดวกให้ติดต่อกลับ",
  "ช่วงเวลาที่สะดวก",
];

function leadExportRow(row: Record<string, unknown>) {
  return [
    row.name,
    row.phone,
    row.age_range,
    row.occupation,
    row.province,
    row.district,
    row.budget,
    exportDate(row.preferred_contact_date),
    exportTime(row.preferred_contact_time),
  ];
}

function excelWorkbook(rows: Record<string, unknown>[]) {
  const rowXml = [leadExportHeader, ...rows.map(leadExportRow)]
    .map(
      (row, index) =>
        `<Row${index === 0 ? ' ss:StyleID="Header"' : ""}>${row
          .map((value) => `<Cell><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`)
          .join("")}</Row>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles><Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#D9EAF7" ss:Pattern="Solid"/></Style></Styles>
 <Worksheet ss:Name="Customer Leads"><Table>${rowXml}</Table></Worksheet>
</Workbook>`;
}

function exportFilename(projectName: string | null, extension: "csv" | "xls") {
  const baseName = `${projectName?.trim() || "Mida Property"}-customer-leads`;
  const encodedName = encodeURIComponent(`${baseName}.${extension}`);
  return `attachment; filename="mida-customer-leads.${extension}"; filename*=UTF-8''${encodedName}`;
}

export async function GET(request: Request, context: RouteContext) {
  const { resource: resourceParam } = await context.params;
  const access = await authorise(resourceParam);
  if ("error" in access) return access.error;
  const searchParams = new URL(request.url).searchParams;
  const exportFormat = searchParams.get("format");
  if (access.resource === "leads" && (exportFormat === "csv" || exportFormat === "excel")) {
    const projectId = searchParams.get("projectId");
    const listed = await listLeads(access.user);
    const rows = projectId ? listed.rows.filter((row) => String(row.project_id) === projectId) : listed.rows;
    const projectName = projectId
      ? ((
          await prisma.project.findFirst({
            where: { id: projectId, ...projectScope(access.user) },
            select: { name_th: true },
          })
        )?.name_th ?? null)
      : null;
    await recordAdminActivity({
      request,
      user: access.user,
      action: "LEADS_EXPORT",
      detail: `ส่งออกรายชื่อผู้สนใจ (${exportFormat === "excel" ? "Excel" : "CSV"})`,
      projectId,
    });
    if (exportFormat === "excel")
      return new Response(excelWorkbook(rows), {
        headers: {
          "Content-Type": "application/vnd.ms-excel; charset=utf-8",
          "Content-Disposition": exportFilename(projectName, "xls"),
        },
      });
    const lines = rows.map((row) => leadExportRow(row).map(csvEscape).join(","));
    return new Response(`\uFEFF${leadExportHeader.map(csvEscape).join(",")}\n${lines.join("\n")}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": exportFilename(projectName, "csv"),
      },
    });
  }
  return NextResponse.json(await list(access.resource, access.user));
}

export async function POST(request: Request, context: RouteContext) {
  const { resource: resourceParam } = await context.params;
  const access = await authorise(resourceParam);
  if ("error" in access) return access.error;
  const body = (await request.json()) as Record<string, unknown>;
  if (
    access.user.role !== "SUPER_ADMIN" &&
    (access.resource === "projects" || !canAccessProject(access.user, value(body, "project_id")))
  )
    return apiError("ไม่มีสิทธิ์จัดการโครงการนี้", 403);
  const address = access.resource === "projects" ? projectAddress(body) : null;
  if (access.resource === "projects" && !address)
    return apiError("กรุณากรอกจังหวัดและเขต / อำเภอของโครงการให้ครบ", 400);
  try {
    let createdId: string | undefined;
    switch (access.resource) {
      case "projects": {
        const row = await prisma.project.create({
          data: {
            slug: value(body, "slug"),
            name_th: value(body, "name_th"),
            name_en: nullable(body, "name_en"),
            location:
              value(body, "location") ||
              [address?.subdistrict, address?.district, address?.province].filter(Boolean).join(" "),
            location_en: nullable(body, "location_en"),
            province: address?.province,
            district: address?.district,
            subdistrict: address?.subdistrict,
            latitude: numberValue(body, "latitude"),
            longitude: numberValue(body, "longitude"),
            ...projectTypeFields(body),
            starting_price: numberValue(body, "starting_price"),
            status: value(body, "status") as ProjectStatus,
            is_featured: boolValue(body, "is_featured"),
            is_new: boolValue(body, "is_new"),
            tags: tagValue(body),
            description: nullable(body, "description"),
            description_en: nullable(body, "description_en"),
          },
        });
        createdId = row.id;
        break;
      }
      case "house-types": {
        const row = await prisma.houseType.create({
          data: {
            project_id: value(body, "project_id"),
            name: value(body, "name"),
            name_en: nullable(body, "name_en"),
            description: nullable(body, "description"),
            description_en: nullable(body, "description_en"),
            bedrooms: numberValue(body, "bedrooms"),
            bathrooms: numberValue(body, "bathrooms"),
            tour_360_url: houseTourUrl(body.tour_360_url),
            usable_area_sqm: numberValue(body, "usable_area_sqm"),
            starting_price: numberValue(body, "starting_price"),
          },
        });
        createdId = row.id;
        break;
      }
      case "facilities":
        createdId = (
          await prisma.facility.create({
            data: {
              project_id: value(body, "project_id"),
              name: value(body, "name"),
              name_en: nullable(body, "name_en"),
              description: nullable(body, "description"),
              description_en: nullable(body, "description_en"),
              sort_order: numberValue(body, "sort_order") ?? 0,
            },
          })
        ).id;
        break;
      case "promotions":
        createdId = (
          await prisma.promotion.create({
            data: {
              project_id: nullable(body, "project_id"),
              title: value(body, "title"),
              title_en: nullable(body, "title_en"),
              body: nullable(body, "body"),
              body_en: nullable(body, "body_en"),
              starts_at: dateValue(body, "starts_at"),
              ends_at: dateValue(body, "ends_at"),
              is_published: boolValue(body, "is_published"),
            },
          })
        ).id;
        break;
      case "news":
        createdId = (
          await prisma.newsItem.create({
            data: {
              project_id: nullable(body, "project_id"),
              category: (value(body, "category") || "NEWS") as NewsCategory,
              title: value(body, "title"),
              title_en: nullable(body, "title_en"),
              body: nullable(body, "body"),
              body_en: nullable(body, "body_en"),
              published_at: dateValue(body, "published_at"),
              is_published: boolValue(body, "is_published"),
            },
          })
        ).id;
        break;
      case "content":
        createdId = (
          await prisma.siteContent.create({
            data: {
              content_key: value(body, "content_key"),
              title: value(body, "title"),
              title_en: nullable(body, "title_en"),
              body: nullable(body, "body"),
              body_en: nullable(body, "body_en"),
            },
          })
        ).id;
        break;
      case "users": {
        const email = userEmailSchema.safeParse(body.email);
        if (!email.success) return apiError("กรุณากรอกอีเมลให้ถูกต้อง", 400);
        if (!isUserRole(body.role)) return apiError("กรุณาเลือก Marketing หรือ Super Admin", 400);
        const projectIds = await assignedProjectIds(body);
        if (!projectIds) return apiError("กรุณาเลือกโครงการที่ถูกต้องอย่างน้อย 1 โครงการสำหรับ Marketing", 400);
        const password = value(body, "password");
        if (password.length < 8) return apiError("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร", 400);
        createdId = (
          await prisma.user.create({
            data: {
              name: value(body, "name"),
              email: email.data,
              password_hash: await bcrypt.hash(password, 12),
              role: body.role,
              is_active: boolValue(body, "is_active"),
              projects: { create: projectIds.map((project_id) => ({ project_id })) },
            },
          })
        ).id;
        break;
      }
      case "leads":
        return apiError("รายชื่อผู้สนใจมาจากแบบฟอร์มหน้าเว็บไซต์", 405);
    }
    if (createdId) {
      await recordAdminActivity({
        request,
        user: access.user,
        action: "ADMIN_CREATE",
        detail: auditDetail(access.resource, "เพิ่ม", body, createdId),
        projectId: await auditProjectId(access.resource, createdId, body),
        newPayload: (await auditPayload(access.resource, createdId)) ?? undefined,
      });
    }
    return NextResponse.json({ ok: true, id: createdId }, { status: 201 });
  } catch (error) {
    if (error instanceof InputFormatError) return apiError(error.message, 400);
    return apiError("บันทึกข้อมูลไม่สำเร็จ กรุณาตรวจสอบข้อมูลซ้ำหรือข้อมูลที่ซ้ำกัน", 400);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { resource: resourceParam } = await context.params;
  const access = await authorise(resourceParam);
  if ("error" in access) return access.error;
  const body = (await request.json()) as Record<string, unknown>;
  const id = value(body, "id");
  if (!idSchema.safeParse(id).success) return apiError("รหัสข้อมูลไม่ถูกต้อง", 400);
  if (
    !(await canAccessRecord(access.user, access.resource, id)) ||
    ("project_id" in body && !canAccessProject(access.user, nullable(body, "project_id")))
  )
    return apiError("ไม่มีสิทธิ์จัดการโครงการนี้", 403);
  const address = access.resource === "projects" ? projectAddress(body) : null;
  if (access.resource === "projects" && !address)
    return apiError("กรุณากรอกจังหวัดและเขต / อำเภอของโครงการให้ครบ", 400);
  try {
    const oldPayload = await auditPayload(access.resource, id);
    switch (access.resource) {
      case "projects":
        await prisma.project.update({
          where: { id },
          data: {
            slug: value(body, "slug"),
            name_th: value(body, "name_th"),
            name_en: nullable(body, "name_en"),
            location:
              value(body, "location") ||
              [address?.subdistrict, address?.district, address?.province].filter(Boolean).join(" "),
            location_en: nullable(body, "location_en"),
            province: address?.province,
            district: address?.district,
            subdistrict: address?.subdistrict,
            latitude: numberValue(body, "latitude"),
            longitude: numberValue(body, "longitude"),
            ...projectTypeFields(body),
            starting_price: numberValue(body, "starting_price"),
            status: value(body, "status") as ProjectStatus,
            is_featured: boolValue(body, "is_featured"),
            is_new: boolValue(body, "is_new"),
            tags: tagValue(body),
            description: nullable(body, "description"),
            description_en: nullable(body, "description_en"),
          },
        });
        break;
      case "house-types":
        await prisma.houseType.update({
          where: { id },
          data: {
            ...(Object.hasOwn(body, "tour_360_url") ? { tour_360_url: houseTourUrl(body.tour_360_url) } : {}),
            project_id: value(body, "project_id"),
            name: value(body, "name"),
            name_en: nullable(body, "name_en"),
            description: nullable(body, "description"),
            description_en: nullable(body, "description_en"),
            bedrooms: numberValue(body, "bedrooms"),
            bathrooms: numberValue(body, "bathrooms"),
            usable_area_sqm: numberValue(body, "usable_area_sqm"),
            starting_price: numberValue(body, "starting_price"),
          },
        });
        break;
      case "facilities":
        await prisma.facility.update({
          where: { id },
          data: {
            project_id: value(body, "project_id"),
            name: value(body, "name"),
            name_en: nullable(body, "name_en"),
            description: nullable(body, "description"),
            description_en: nullable(body, "description_en"),
            sort_order: numberValue(body, "sort_order") ?? 0,
          },
        });
        break;
      case "promotions":
        await prisma.promotion.update({
          where: { id },
          data: {
            project_id: nullable(body, "project_id"),
            title: value(body, "title"),
            title_en: nullable(body, "title_en"),
            body: nullable(body, "body"),
            body_en: nullable(body, "body_en"),
            starts_at: dateValue(body, "starts_at"),
            ends_at: dateValue(body, "ends_at"),
            is_published: boolValue(body, "is_published"),
          },
        });
        break;
      case "news":
        await prisma.newsItem.update({
          where: { id },
          data: {
            project_id: nullable(body, "project_id"),
            category: (value(body, "category") || "NEWS") as NewsCategory,
            title: value(body, "title"),
            title_en: nullable(body, "title_en"),
            body: nullable(body, "body"),
            body_en: nullable(body, "body_en"),
            published_at: dateValue(body, "published_at"),
            is_published: boolValue(body, "is_published"),
          },
        });
        break;
      case "leads":
        await prisma.lead.update({ where: { id }, data: { status: (value(body, "status") || "NEW") as LeadStatus } });
        break;
      case "content":
        await prisma.siteContent.update({
          where: { id },
          data: {
            content_key: value(body, "content_key"),
            title: value(body, "title"),
            title_en: nullable(body, "title_en"),
            body: nullable(body, "body"),
            body_en: nullable(body, "body_en"),
          },
        });
        break;
      case "users": {
        const email = userEmailSchema.safeParse(body.email);
        if (!email.success) return apiError("กรุณากรอกอีเมลให้ถูกต้อง", 400);
        const password = value(body, "password");
        if (password && password.length < 8) return apiError("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร", 400);
        if (id === access.user.id) {
          await prisma.user.update({
            where: { id },
            data: {
              name: value(body, "name"),
              email: email.data,
              ...(password ? { password_hash: await bcrypt.hash(password, 12) } : {}),
            },
          });
          break;
        }
        if (!isUserRole(body.role)) return apiError("กรุณาเลือก Marketing หรือ Super Admin", 400);
        const projectIds = await assignedProjectIds(body);
        if (!projectIds) return apiError("กรุณาเลือกโครงการที่ถูกต้องอย่างน้อย 1 โครงการสำหรับ Marketing", 400);
        await prisma.user.update({
          where: { id },
          data: {
            name: value(body, "name"),
            email: email.data,
            role: body.role,
            is_active: boolValue(body, "is_active"),
            projects: { deleteMany: {}, create: projectIds.map((project_id) => ({ project_id })) },
            ...(password ? { password_hash: await bcrypt.hash(password, 12) } : {}),
          },
        });
        break;
      }
    }
    await recordAdminActivity({
      request,
      user: access.user,
      action: "ADMIN_UPDATE",
      detail: auditDetail(access.resource, "แก้ไข", body, id),
      projectId: await auditProjectId(access.resource, id, body),
      oldPayload: oldPayload ?? undefined,
      newPayload: (await auditPayload(access.resource, id)) ?? undefined,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof InputFormatError) return apiError(error.message, 400);
    return apiError("แก้ไขข้อมูลไม่สำเร็จ", 400);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { resource: resourceParam } = await context.params;
  const access = await authorise(resourceParam);
  if ("error" in access) return access.error;
  const parsedId = idSchema.safeParse(((await request.json()) as { id?: string }).id);
  if (!parsedId.success) return apiError("รหัสข้อมูลไม่ถูกต้อง", 400);
  const id = parsedId.data;
  if (!(await canAccessRecord(access.user, access.resource, id))) return apiError("ไม่มีสิทธิ์จัดการโครงการนี้", 403);
  if (access.resource === "users" && id === access.user.id) return apiError("ไม่สามารถลบบัญชีที่กำลังใช้งาน", 400);
  try {
    const projectId = await auditProjectId(access.resource, id, {});
    switch (access.resource) {
      case "projects":
        await prisma.project.delete({ where: { id } });
        break;
      case "house-types":
        await prisma.houseType.delete({ where: { id } });
        break;
      case "facilities": {
        const assets = await prisma.$transaction(async (tx) => {
          const media = await tx.mediaAsset.findMany({
            where: { entity_type: "facilities", entity_id: id },
            select: { storage_key: true },
          });
          await tx.mediaAsset.deleteMany({ where: { entity_type: "facilities", entity_id: id } });
          await tx.facility.delete({ where: { id } });
          return media;
        });
        const directory = path.resolve(process.env.UPLOADS_DIRECTORY || path.join(process.cwd(), "public", "uploads"));
        await Promise.all(
          assets.map(async (asset) => {
            try {
              await unlink(path.join(directory, path.basename(asset.storage_key)));
            } catch (error) {
              if ((error as NodeJS.ErrnoException).code !== "ENOENT")
                console.error("Unable to remove facility upload", { facilityId: id });
            }
          }),
        );
        break;
      }
      case "promotions":
        await prisma.promotion.delete({ where: { id } });
        break;
      case "news":
        await prisma.newsItem.delete({ where: { id } });
        break;
      case "leads":
        await prisma.lead.delete({ where: { id } });
        break;
      case "content":
        await prisma.siteContent.delete({ where: { id } });
        break;
      case "users":
        await prisma.user.delete({ where: { id } });
        break;
    }
    await recordAdminActivity({
      request,
      user: access.user,
      action: "ADMIN_DELETE",
      detail: auditDetail(access.resource, "ลบ", {}, id),
      projectId,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return apiError("ไม่พบข้อมูล", 404);
  }
}
