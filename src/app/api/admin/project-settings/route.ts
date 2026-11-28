import { NextResponse } from "next/server";
import { z } from "zod";
import { InputFormatError, isPhoneNumber, parseNumericInput, phoneMaxLength } from "@/lib/input-format";
import type { Prisma } from "@/generated/prisma/client";
import { recordAdminActivity } from "@/lib/admin-activity";
import { getSession } from "@/lib/auth";
import { canAccessProject } from "@/lib/project-access";
import { resolveGoogleMapsCoordinates } from "@/lib/map-coordinates";
import { prisma } from "@/lib/prisma";

const idSchema = z.string().uuid();
const fields = [
  "hero_title_th",
  "hero_title_en",
  "hero_subtitle_th",
  "hero_subtitle_en",
  "phone",
  "email",
  "facebook_url",
  "line_url",
  "map_url",
  "virtual_tour_url",
  "nearby_places_th",
  "nearby_places_en",
  "care_warranty",
  "care_maintenance",
  "care_common_area",
] as const;

async function authorise() {
  const user = await getSession();
  return user;
}
function nullable(body: Record<string, unknown>, field: string) {
  const value = String(body[field] ?? "").trim();
  return value || null;
}
function settingsPayload(
  project: { id: string; latitude: unknown; longitude: unknown; settings: unknown },
  submittedFields: readonly string[],
  includeCoordinates: boolean,
): Prisma.InputJsonObject {
  const settings = (project.settings ?? {}) as Record<string, unknown>;
  return JSON.parse(
    JSON.stringify({
      project_id: project.id,
      ...(includeCoordinates ? { latitude: project.latitude, longitude: project.longitude } : {}),
      settings: Object.fromEntries(submittedFields.map((field) => [field, settings[field] ?? null])),
    }),
  ) as Prisma.InputJsonObject;
}

export async function GET(request: Request) {
  const user = await authorise();
  if (!user) return NextResponse.json({ message: "กรุณาเข้าสู่ระบบด้วยสิทธิ์ผู้ดูแล" }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get("projectId") ?? "";
  if (!idSchema.safeParse(projectId).success)
    return NextResponse.json({ message: "รหัสโครงการไม่ถูกต้อง" }, { status: 400 });
  if (!canAccessProject(user, projectId))
    return NextResponse.json({ message: "ไม่มีสิทธิ์จัดการโครงการนี้" }, { status: 403 });
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { latitude: true, longitude: true, settings: true },
  });
  if (!project) return NextResponse.json({ settings: null });
  return NextResponse.json({
    settings: {
      ...(project.settings ?? { project_id: projectId }),
      latitude: project.latitude === null ? null : Number(project.latitude),
      longitude: project.longitude === null ? null : Number(project.longitude),
    },
  });
}

export async function PUT(request: Request) {
  const user = await authorise();
  if (!user) return NextResponse.json({ message: "กรุณาเข้าสู่ระบบด้วยสิทธิ์ผู้ดูแล" }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  const projectId = String(body.project_id ?? "");
  if (!idSchema.safeParse(projectId).success)
    return NextResponse.json({ message: "รหัสโครงการไม่ถูกต้อง" }, { status: 400 });
  if (!canAccessProject(user, projectId))
    return NextResponse.json({ message: "ไม่มีสิทธิ์จัดการโครงการนี้" }, { status: 403 });
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, latitude: true, longitude: true, settings: true },
  });
  if (!project) return NextResponse.json({ message: "ไม่พบโครงการ" }, { status: 404 });
  const submittedFields = fields.filter((field) => Object.prototype.hasOwnProperty.call(body, field));
  const hasCoordinates =
    Object.prototype.hasOwnProperty.call(body, "latitude") || Object.prototype.hasOwnProperty.call(body, "longitude");
  if (!submittedFields.length && !hasCoordinates)
    return NextResponse.json({ message: "ไม่พบข้อมูลสำหรับบันทึก" }, { status: 400 });

  const phone = nullable(body, "phone");
  const email = nullable(body, "email");
  if (phone && (typeof body.phone !== "string" || phone.length > phoneMaxLength || !isPhoneNumber(phone))) {
    return NextResponse.json({ message: "กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง" }, { status: 400 });
  }
  if (email && !z.string().max(190).email().safeParse(email).success) {
    return NextResponse.json({ message: "กรุณากรอกอีเมลให้ถูกต้อง" }, { status: 400 });
  }

  const mapCoordinates = body.map_url
    ? await resolveGoogleMapsCoordinates(String(body.map_url)).catch(() => null)
    : null;
  try {
    const latitude =
      mapCoordinates?.latitude ??
      (Object.hasOwn(body, "latitude") ? parseNumericInput(body.latitude, "latitude") : undefined);
    const longitude =
      mapCoordinates?.longitude ??
      (Object.hasOwn(body, "longitude") ? parseNumericInput(body.longitude, "longitude") : undefined);
    const operations: Prisma.PrismaPromise<unknown>[] = [];
    if (submittedFields.length) {
      const settingsData = Object.fromEntries(
        submittedFields.map((field) => [field, nullable(body, field)]),
      ) as Prisma.ProjectSettingUncheckedUpdateInput;
      operations.push(
        prisma.projectSetting.upsert({
          where: { project_id: projectId },
          create: { project_id: projectId, ...settingsData } as Prisma.ProjectSettingUncheckedCreateInput,
          update: settingsData,
        }),
      );
    }
    if (hasCoordinates || mapCoordinates) {
      operations.push(
        prisma.project.update({
          where: { id: projectId },
          data: { ...(latitude !== undefined ? { latitude } : {}), ...(longitude !== undefined ? { longitude } : {}) },
        }),
      );
    }
    await prisma.$transaction(operations);
  } catch (error) {
    if (error instanceof InputFormatError) return NextResponse.json({ message: error.message }, { status: 400 });
    // Keep the client response safe, while preserving the database error in the server log for diagnosis.
    console.error("Unable to save project settings", { projectId, error });
    return NextResponse.json({ message: "บันทึกข้อมูลไม่สำเร็จ" }, { status: 500 });
  }
  const updatedProject = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, latitude: true, longitude: true, settings: true },
  });
  await recordAdminActivity({
    request,
    user,
    action: "ADMIN_UPDATE",
    detail: `แก้ไข${[
      submittedFields.some((field) => field.startsWith("hero_")) ? "ข้อมูลหน้าหลักโครงการ" : "",
      submittedFields.some((field) => ["phone", "email", "facebook_url", "line_url"].includes(field))
        ? "ข้อมูลติดต่อ"
        : "",
      submittedFields.some((field) => ["map_url", "nearby_places_th", "nearby_places_en"].includes(field)) ||
      hasCoordinates
        ? "แผนที่และสถานที่ใกล้เคียง"
        : "",
      submittedFields.some((field) => field.startsWith("care_")) ? "บริการหลังการขาย" : "",
    ]
      .filter(Boolean)
      .join(" / ")}`,
    projectId,
    oldPayload: settingsPayload(project, submittedFields, hasCoordinates || Boolean(mapCoordinates)),
    newPayload: updatedProject
      ? settingsPayload(updatedProject, submittedFields, hasCoordinates || Boolean(mapCoordinates))
      : undefined,
  });
  return NextResponse.json({ ok: true, coordinates: mapCoordinates });
}
