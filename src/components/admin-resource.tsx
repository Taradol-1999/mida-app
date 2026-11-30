"use client";

import { AdminFeedback, useAdminFeedback } from "@/components/admin-feedback";
import { userRoleOptions } from "@/lib/user-roles";

import { BannerMediaUpload } from "@/components/banner-media-upload";
import { Input, Textarea, Select } from "@/components/ui/form-controls";
import { PasswordInput } from "@/components/ui/password-input";
import { confirmDelete } from "@/lib/admin-alert";
/* eslint-disable react-hooks/set-state-in-effect */

import { FormEvent, useCallback, useEffect, useState } from "react";
import type { AdminResource } from "@/lib/admin-resources";

type Field = {
  name: string;
  label: string;
  hint?: string;
  type?: "text" | "number" | "textarea" | "select" | "checkbox" | "datetime" | "project" | "password" | "email" | "url";
  options?: [string, string][];
  required?: boolean;
  wide?: boolean;
};
type Config = {
  eyebrow: string;
  title: string;
  intro: string;
  formTitle: string;
  fields: Field[];
  columns: [string, string][];
  canCreate?: boolean;
  exportUrl?: string;
  exportExcelUrl?: string;
};

const configs: Record<AdminResource, Config> = {
  projects: {
    eyebrow: "MIDA PROPERTY",
    title: "จัดการโครงการ",
    intro: "สร้างโครงการใหม่และดูแลข้อมูลที่แสดงบนเว็บไซต์",
    formTitle: "เพิ่ม / แก้ไขโครงการ",
    fields: [
      { name: "name_th", label: "ชื่อโครงการ (TH)", required: true },
      { name: "name_en", label: "ชื่อโครงการ (EN)" },
      { name: "slug", label: "Slug สำหรับ URL", hint: "เช่น grand-village-petchkasem", required: true },
      { name: "province", label: "จังหวัด", required: true },
      { name: "district", label: "เขต / อำเภอ", required: true },
      {
        name: "property_type",
        label: "ประเภทโครงการหลัก",
        type: "select",
        required: true,
        options: [
          ["DETACHED_HOUSE", "บ้านเดี่ยว"],
          ["SEMI_DETACHED", "บ้านแฝด"],
          ["TOWNHOME", "ทาวน์โฮม"],
          ["COMMERCIAL", "อาคารพาณิชย์"],
        ],
      },
      { name: "starting_price", label: "ราคาเริ่มต้น (บาท)", type: "number" },
      {
        name: "status",
        label: "สถานะการแสดงผล",
        type: "select",
        required: true,
        options: [
          ["READY", "พร้อมอยู่ / เปิดขาย"],
          ["CONSTRUCTION", "กำลังก่อสร้าง"],
          ["ARCHIVED", "เก็บถาวร / ซ่อน"],
        ],
      },
      { name: "description", label: "รายละเอียดโครงการ", type: "textarea", wide: true },
      { name: "description_en", label: "รายละเอียดโครงการ (EN)", type: "textarea", wide: true },
    ],
    columns: [
      ["name_th", "โครงการ"],
      ["province", "จังหวัด"],
      ["property_type", "ประเภท"],
      ["starting_price", "ราคาเริ่มต้น"],
      ["status", "สถานะ"],
    ],
  },
  "house-types": {
    eyebrow: "PROJECT CMS",
    title: "จัดการแบบบ้าน",
    intro: "เพิ่มข้อมูลพื้นที่ใช้สอยและฟังก์ชันของแต่ละแบบบ้าน",
    formTitle: "เพิ่ม / แก้ไขแบบบ้าน",
    fields: [
      { name: "project_id", label: "โครงการ", type: "project", required: true },
      { name: "name", label: "ชื่อแบบบ้าน (TH)", required: true },
      { name: "name_en", label: "ชื่อแบบบ้าน (EN)" },
      { name: "bedrooms", label: "ห้องนอน", type: "number" },
      { name: "bathrooms", label: "ห้องน้ำ", type: "number" },
      { name: "usable_area_sqm", label: "พื้นที่ใช้สอย (ตร.ม.)", type: "number" },
      { name: "starting_price", label: "ราคาเริ่มต้น (บาท)", type: "number" },
      { name: "tour_360_url", label: "ลิงก์ภาพ 360 องศา", type: "url", wide: true },
      { name: "description", label: "รายละเอียดแบบบ้าน", type: "textarea", wide: true },
      { name: "description_en", label: "รายละเอียดแบบบ้าน (EN)", type: "textarea", wide: true },
    ],
    columns: [
      ["project_name", "โครงการ"],
      ["name", "แบบบ้าน"],
      ["bedrooms", "ห้องนอน"],
      ["bathrooms", "ห้องน้ำ"],
      ["usable_area_sqm", "พื้นที่ใช้สอย"],
    ],
  },
  facilities: {
    eyebrow: "PROJECT CMS",
    title: "สิ่งอำนวยความสะดวก",
    intro: "จัดการไฮไลท์และส่วนกลางของแต่ละโครงการ",
    formTitle: "เพิ่มสิ่งอำนวยความสะดวก",
    fields: [
      { name: "project_id", label: "โครงการ", type: "project", required: true },
      { name: "name", label: "ชื่อสิ่งอำนวยความสะดวก (TH)", required: true },
      { name: "name_en", label: "ชื่อสิ่งอำนวยความสะดวก (EN)" },
      { name: "sort_order", label: "ลำดับการแสดง", type: "number" },
      { name: "description", label: "รายละเอียดเพิ่มเติม", type: "textarea", wide: true },
      { name: "description_en", label: "รายละเอียดเพิ่มเติม (EN)", type: "textarea", wide: true },
    ],
    columns: [
      ["project_name", "โครงการ"],
      ["name", "รายการ"],
      ["sort_order", "ลำดับ"],
    ],
  },
  promotions: {
    eyebrow: "PROJECT CMS",
    title: "โปรโมชั่นและแคมเปญ",
    intro: "กำหนดสิทธิพิเศษ ช่วงเวลา และสถานะการเผยแพร่",
    formTitle: "เพิ่มโปรโมชั่น / แคมเปญ",
    fields: [
      { name: "project_id", label: "โครงการ", type: "project" },
      { name: "title", label: "หัวข้อโปรโมชั่น (TH)", required: true },
      { name: "title_en", label: "หัวข้อโปรโมชั่น (EN)" },
      { name: "starts_at", label: "วันเริ่มแคมเปญ", type: "datetime" },
      { name: "ends_at", label: "วันสิ้นสุดแคมเปญ", type: "datetime" },
      { name: "body", label: "รายละเอียดและเงื่อนไข", type: "textarea", wide: true },
      { name: "body_en", label: "รายละเอียดและเงื่อนไข (EN)", type: "textarea", wide: true },
      { name: "is_published", label: "แสดงผลทันที (Active)", type: "checkbox" },
    ],
    columns: [
      ["project_name", "โครงการ"],
      ["title", "หัวข้อโปรโมชั่น"],
      ["media_count", "รูปภาพ"],
      ["is_published", "สถานะ"],
      ["created_at", "สร้างเมื่อ"],
    ],
  },
  news: {
    eyebrow: "PROJECT CMS",
    title: "ข่าวสารและกิจกรรม",
    intro: "เผยแพร่ข่าวประชาสัมพันธ์และกิจกรรมของโครงการ",
    formTitle: "เพิ่มข่าวสาร / กิจกรรม",
    fields: [
      { name: "project_id", label: "โครงการ", type: "project" },
      {
        name: "category",
        label: "หมวดหมู่",
        type: "select",
        required: true,
        options: [
          ["NEWS", "ข่าวประชาสัมพันธ์"],
          ["EVENT", "กิจกรรมประจำโครงการ"],
        ],
      },
      { name: "title", label: "หัวข้อข่าวสาร (TH)", required: true, wide: true },
      { name: "title_en", label: "หัวข้อข่าวสาร (EN)", wide: true },
      { name: "published_at", label: "วันเผยแพร่", type: "datetime" },
      { name: "is_published", label: "เผยแพร่ข่าวสารนี้", type: "checkbox" },
      { name: "body", label: "เนื้อหาข่าวสารแบบย่อ", type: "textarea", wide: true },
      { name: "body_en", label: "เนื้อหาข่าวสารแบบย่อ (EN)", type: "textarea", wide: true },
    ],
    columns: [
      ["category", "หมวดหมู่"],
      ["title", "หัวข้อข่าวสาร"],
      ["project_name", "โครงการ"],
      ["media_count", "รูปภาพ"],
      ["is_published", "สถานะ"],
    ],
  },
  leads: {
    eyebrow: "CUSTOMER RELATION",
    title: "รายชื่อผู้ลงทะเบียน",
    intro: "ติดตามผลลูกค้าที่ส่งข้อมูลจากแบบฟอร์มหน้าเว็บไซต์",
    formTitle: "ข้อมูลผู้ลงทะเบียน",
    fields: [],
    columns: [
      ["name", "ชื่อ-นามสกุล"],
      ["phone", "เบอร์โทรศัพท์"],
      ["age_range", "ช่วงอายุ"],
      ["occupation", "อาชีพ"],
      ["province", "จังหวัด"],
      ["district", "เขต / อำเภอ"],
      ["budget", "งบประมาณ"],
      ["preferred_contact_date", "วันที่สะดวกให้ติดต่อกลับ"],
      ["preferred_contact_time", "ช่วงเวลาที่สะดวก"],
    ],
    canCreate: false,
    exportUrl: "/api/admin/leads?format=csv",
    exportExcelUrl: "/api/admin/leads?format=excel",
  },
  content: {
    eyebrow: "WEBSITE CMS",
    title: "ข้อมูลหน้าหลักและติดต่อ",
    intro: "แก้ไขข้อความ Hero หน้าแรกและช่องทางติดต่อที่แสดงบนเว็บไซต์",
    formTitle: "เพิ่ม / แก้ไขเนื้อหาเว็บไซต์",
    fields: [
      { name: "content_key", label: "Content key", hint: "home_hero หรือ contact", required: true },
      { name: "title", label: "หัวข้อ (TH)", required: true },
      { name: "title_en", label: "หัวข้อ (EN)" },
      { name: "body", label: "รายละเอียดเนื้อหา", type: "textarea", wide: true },
      { name: "body_en", label: "รายละเอียดเนื้อหา (EN)", type: "textarea", wide: true },
    ],
    columns: [
      ["content_key", "Content key"],
      ["title", "หัวข้อ"],
      ["updated_at", "อัปเดตล่าสุด"],
    ],
  },
  users: {
    eyebrow: "SYSTEM SETTINGS",
    title: "จัดการผู้ใช้งาน",
    intro: "กำหนดสิทธิ์และสร้างบัญชีสำหรับเข้าจัดการระบบ",
    formTitle: "เพิ่มผู้ใช้งานใหม่",
    fields: [
      { name: "name", label: "ชื่อ-นามสกุล", required: true },
      { name: "email", label: "อีเมลใช้งาน (Username)", type: "email", required: true },
      { name: "password", label: "รหัสผ่าน", hint: "อย่างน้อย 8 ตัวอักษร", type: "password" },
      {
        name: "role",
        label: "ระดับสิทธิ์การใช้งาน",
        type: "select",
        required: true,
        options: userRoleOptions,
      },
      { name: "is_active", label: "เปิดใช้งานบัญชี", type: "checkbox" },
    ],
    columns: [
      ["name", "ผู้ใช้งาน"],
      ["email", "อีเมล"],
      ["role", "ระดับสิทธิ์"],
      ["projects", "โครงการที่ดูแล"],
      ["is_active", "สถานะบัญชี"],
      ["created_at", "สร้างเมื่อ"],
    ],
  },
};

function initialValues(config: Config) {
  return {
    ...Object.fromEntries(config.fields.map((field) => [field.name, field.type === "checkbox" ? false : ""])),
    project_ids: [],
  };
}
function display(field: string, value: unknown) {
  if (field === "media_count") return `${Number(value ?? 0).toLocaleString("th-TH")} รูป`;
  if (field === "projects" && Array.isArray(value))
    return (
      value
        .map((item) => item.project?.name_th)
        .filter(Boolean)
        .join(", ") || "-"
    );
  if (field === "role") return userRoleOptions.find(([role]) => role === value)?.[1] ?? "-";
  if (field === "is_published" || field === "is_active")
    return value === true || value === 1 ? "เปิดใช้งาน" : "แบบร่าง / ปิด";
  if (!value) return "-";
  if (field === "preferred_contact_date") return new Date(String(value)).toLocaleDateString("th-TH");
  if (field === "preferred_contact_time") {
    const date = new Date(String(value));
    return Number.isNaN(date.valueOf()) ? String(value).slice(0, 5) : `${date.toISOString().slice(11, 16)} น.`;
  }
  if (field.includes("price") && Number.isFinite(Number(value))) return `${Number(value).toLocaleString("th-TH")} บาท`;
  if (field.endsWith("_at") || field === "created_at" || field === "updated_at")
    return new Date(String(value)).toLocaleDateString("th-TH");
  return String(value);
}
function badge(field: string, value: unknown) {
  const text = display(field, value);
  if (field === "status")
    return value === "CONTACTED" || value === "CLOSED"
      ? "bg-emerald-100 text-emerald-700"
      : value === "QUALIFIED"
        ? "bg-brand-soft text-brand-primary"
        : "bg-amber-100 text-amber-800";
  if (field === "is_published" || field === "is_active")
    return value === true || value === 1 ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500";
  if (field === "role")
    return value === "SUPER_ADMIN" ? "bg-brand-primary text-white" : "bg-brand-soft text-brand-primary";
  return "bg-slate-100 text-slate-600";
}
function toInputValue(field: Field, value: unknown) {
  if (field.type !== "datetime" || !value) return value ?? "";
  const date = new Date(String(value));
  return Number.isNaN(date.valueOf()) ? "" : date.toISOString().slice(0, 16);
}

export function AdminResourceManager({ resource }: { resource: AdminResource }) {
  const config = configs[resource];
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [projects, setProjects] = useState<Record<string, string>[]>([]);
  const [form, setForm] = useState<Record<string, unknown>>(() => initialValues(config));
  const [editing, setEditing] = useState<string | null>(null);
  const [isEditingCurrentUser, setIsEditingCurrentUser] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [message, setMessage] = useAdminFeedback();
  const [busy, setBusy] = useState(false);
  const [contentMediaFiles, setContentMediaFiles] = useState<File[]>([]);
  const [contentMedia, setContentMedia] = useState<{ id: string; name: string; mimeType: string; url: string }[]>([]);
  const contentResource = resource === "promotions" || resource === "news";
  const load = useCallback(async () => {
    const response = await fetch(`/api/admin/${resource}`);
    if (!response.ok) {
      setMessage("ไม่สามารถโหลดข้อมูลได้");
      return;
    }
    const data = await response.json();
    setRows(data.rows ?? []);
    setProjects(data.projectOptions ?? []);
  }, [resource, setMessage]);
  // This starts a network request; state changes happen after the request resolves.
  useEffect(() => {
    void load();
  }, [load]);

  const reset = () => {
    setEditing(null);
    setIsEditingCurrentUser(false);
    setIsFormOpen(false);
    setForm(initialValues(config));
    setMessage("");
    setContentMediaFiles([]);
    setContentMedia([]);
  };
  const openCreateUser = () => {
    setEditing(null);
    setIsEditingCurrentUser(false);
    setForm(initialValues(config));
    setMessage("");
    setContentMediaFiles([]);
    setContentMedia([]);
    setIsFormOpen(true);
  };
  const setField = (name: string, value: unknown) => setForm((current) => ({ ...current, [name]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const response = await fetch(`/api/admin/${resource}`, {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editing ? { ...form, id: editing } : form),
    });
    const result = await response.json();
    if (!response.ok) {
      setBusy(false);
      setMessage(result.message ?? "บันทึกไม่สำเร็จ");
      return;
    }
    const savedId = editing ?? String(result.id ?? "");
    if (contentResource && savedId) {
      for (const file of contentMediaFiles) {
        const upload = new FormData();
        upload.set("entityType", resource);
        upload.set("entityId", savedId);
        upload.set("mediaKind", "gallery");
        upload.set("file", file);
        const mediaResponse = await fetch("/api/admin/media", { method: "POST", body: upload });
        if (!mediaResponse.ok) {
          const mediaResult = await mediaResponse.json();
          setBusy(false);
          setMessage(mediaResult.message ?? "บันทึกข้อมูลแล้ว แต่อัปโหลดรูปภาพไม่สำเร็จ");
          return;
        }
      }
    }
    setBusy(false);
    reset();
    setMessage("บันทึกข้อมูลเรียบร้อย", "success");
    await load();
  };
  const edit = async (row: Record<string, unknown>) => {
    setEditing(String(row.id));
    setIsEditingCurrentUser(Boolean(row.is_current_user));
    setIsFormOpen(true);
    setForm({
      ...Object.fromEntries(
        config.fields.map((field) => [
          field.name,
          field.type === "checkbox" ? Boolean(row[field.name]) : toInputValue(field, row[field.name]),
        ]),
      ),
      project_ids: Array.isArray(row.projects) ? row.projects.map((item) => item.project_id) : [],
    });
    setContentMediaFiles([]);
    if (contentResource) {
      const response = await fetch(
        `/api/admin/media?entityType=${resource}&entityId=${row.id}&mediaKind=gallery&list=1`,
      );
      const data = response.ok ? await response.json() : { rows: [] };
      setContentMedia(data.rows ?? []);
    } else {
      setContentMedia([]);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const removeContentMedia = async (id: string) => {
    if (!editing || !contentResource) return;
    if (!(await confirmDelete("ต้องการลบรูปภาพนี้หรือไม่?", "ยืนยันการลบรูปภาพ"))) return;
    const response = await fetch(
      `/api/admin/media?entityType=${resource}&entityId=${editing}&mediaKind=gallery&mediaId=${id}`,
      { method: "DELETE" },
    );
    if (response.ok) {
      setContentMedia((items) => items.filter((item) => item.id !== id));
      setMessage("ลบรูปภาพเรียบร้อย", "success");
    } else setMessage("ลบรูปภาพไม่สำเร็จ");
  };
  const remove = async (id: string) => {
    if (!(await confirmDelete("ต้องการลบรายการนี้หรือไม่?"))) return;
    const response = await fetch(`/api/admin/${resource}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const result = await response.json();
    if (!response.ok) setMessage(result.message ?? "ลบข้อมูลไม่สำเร็จ");
    else {
      setMessage("ลบรายการแล้ว", "success");
      await load();
    }
  };

  const formCard = (config.canCreate !== false || editing) && (
    <form
      onSubmit={submit}
      className={`admin-card md:p-6 ${resource === "users" ? "max-h-[calc(100vh-5rem)] overflow-y-auto" : ""}`}
    >
      <div className="mb-5 border-b border-slate-100 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-800">
              {editing ? `แก้ไข: ${config.formTitle}` : config.formTitle}
            </h2>
          </div>
          {(editing || resource === "users") && (
            <button type="button" onClick={reset} className="text-sm font-semibold text-slate-500 hover:text-slate-800">
              <i className="fa-solid fa-xmark mr-1" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="grid gap-4">
        {config.fields.map((field) => (
          <label
            key={field.name}
            className={`block text-sm font-semibold text-slate-700 ${field.wide || field.type === "textarea" ? "md:col-span-2" : ""}`}
          >
            {field.type === "checkbox" ? (
              <span className="mt-2 flex cursor-pointer items-center gap-2 rounded-lg bg-slate-50 px-3 py-3">
                <Input
                  type="checkbox"
                  checked={Boolean(form[field.name])}
                  disabled={isEditingCurrentUser && field.name === "is_active"}
                  onChange={(event) => setField(field.name, event.target.checked)}
                  className="size-4 accent-brand-primary"
                />
                {field.label}
              </span>
            ) : (
              <>
                {field.label}
                {field.required && <span className="ml-1 text-rose-500">*</span>}
                {field.type === "textarea" ? (
                  <Textarea
                    required={field.required}
                    value={String(form[field.name] ?? "")}
                    onChange={(event) => setField(field.name, event.target.value)}
                    className="min-h-28"
                  />
                ) : field.type === "select" || field.type === "project" ? (
                  <Select
                    required={field.required}
                    disabled={isEditingCurrentUser && field.name === "role"}
                    value={String(form[field.name] ?? "")}
                    onChange={(event) => setField(field.name, event.target.value)}
                  >
                    <option value="">{field.type === "project" ? "-- ไม่ระบุโครงการ --" : "-- เลือกข้อมูล --"}</option>
                    {field.type === "project"
                      ? projects.map((project) => (
                          <option key={project.id} value={project.id}>
                            {project.name_th}
                          </option>
                        ))
                      : field.options?.map(([option, label]) => (
                          <option key={option} value={option}>
                            {label}
                          </option>
                        ))}
                  </Select>
                ) : field.type === "password" ? (
                  <PasswordInput
                    required={field.required}
                    name={field.name}
                    autoComplete="new-password"
                    value={String(form[field.name] ?? "")}
                    onChange={(event) => setField(field.name, event.target.value)}
                  />
                ) : (
                  <Input
                    required={field.required}
                    name={field.name}
                    maxLength={field.type === "email" ? 190 : undefined}
                    type={field.type === "datetime" ? "datetime-local" : (field.type ?? "text")}
                    value={String(form[field.name] ?? "")}
                    onChange={(event) => setField(field.name, event.target.value)}
                  />
                )}
                {field.hint && <span className="mt-1 block text-xs font-normal text-slate-400">{field.hint}</span>}
              </>
            )}
          </label>
        ))}
      </div>
      {resource === "users" && form.role === "MARKETING" && !isEditingCurrentUser && (
        <fieldset className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <legend className="px-1 text-sm font-semibold text-brand-primary">
            โครงการที่ดูแล <span className="text-rose-600">*</span>
          </legend>
          <p className="mb-3 text-xs text-slate-500">
            เลือกได้หลายโครงการ ผู้ใช้จะเห็นและจัดการได้เฉพาะโครงการที่เลือก
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {projects.map((project) => {
              const selected = Array.isArray(form.project_ids) ? (form.project_ids as string[]) : [];
              return (
                <label
                  key={project.id}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm text-brand-text"
                >
                  <Input
                    type="checkbox"
                    checked={selected.includes(project.id)}
                    disabled={busy}
                    onChange={(event) =>
                      setField(
                        "project_ids",
                        event.target.checked ? [...selected, project.id] : selected.filter((id) => id !== project.id),
                      )
                    }
                    className="size-4 accent-brand-primary"
                  />
                  {project.name_th}
                </label>
              );
            })}
          </div>
          {!projects.length && (
            <p className="text-sm text-slate-500">ยังไม่มีโครงการ กรุณาเพิ่มโครงการก่อนสร้างบัญชี Marketing</p>
          )}
        </fieldset>
      )}
      {resource === "users" && form.role === "SUPER_ADMIN" && (
        <p className="mt-4 text-sm text-brand-primary">Super Admin เข้าถึงทุกโครงการได้โดยอัตโนมัติ</p>
      )}
      {resource === "users" && isEditingCurrentUser && (
        <p className="mt-4 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-primary">
          บัญชีปัจจุบันแก้ไขชื่อ อีเมล และรหัสผ่านได้ ส่วนระดับสิทธิ์ สถานะบัญชี และโครงการที่ดูแลถูกล็อกไว้
        </p>
      )}
      {contentResource && (
        <div className="mt-5">
          <BannerMediaUpload
            imageSizeHint="1600 × 800 พิกเซล (2:1)"
            title="รูปภาพประกอบข่าวสาร / โปรโมชั่น"
            allowVideo={false}
            media={contentMedia}
            files={contentMediaFiles}
            onFilesChange={setContentMediaFiles}
            onRemove={removeContentMedia}
            disabled={busy}
          />
          <p className="mt-2 text-xs text-slate-500">
            รูปแรกใช้เป็นภาพหน้าปกในการ์ด หากเลือกโครงการ รายการนี้จะแสดงและกดไปยังหน้าโครงการได้
          </p>
        </div>
      )}
      <AdminFeedback notice={message} />
      <button disabled={busy} className="mt-5 admin-button-primary">
        {busy
          ? "กำลังบันทึก..."
          : editing
            ? "บันทึกการแก้ไข"
            : resource === "users"
              ? "ยืนยันเพิ่มผู้ใช้งาน"
              : "บันทึกข้อมูล"}
      </button>
    </form>
  );
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">{config.eyebrow}</p>
          <h1 className="mt-1 text-xl font-bold text-slate-800">{config.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{config.intro}</p>
        </div>
        {config.exportUrl && (
          <div className="flex flex-wrap gap-2">
            <a
              href={config.exportUrl}
              className="rounded-lg border border-emerald-600 px-4 py-2 text-sm font-bold text-emerald-700 shadow-sm transition hover:bg-emerald-50"
            >
              <i className="fa-solid fa-file-csv mr-2" aria-hidden="true" />
              Export CSV
            </a>
            {config.exportExcelUrl && (
              <a
                href={config.exportExcelUrl}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <i className="fa-solid fa-file-excel mr-2" aria-hidden="true" />
                Export Excel
              </a>
            )}
          </div>
        )}
        {resource === "users" && (
          <button type="button" onClick={openCreateUser} className="admin-button-primary">
            <i className="fa-solid fa-user-plus" aria-hidden="true" />
            เพิ่มผู้ใช้งานใหม่
          </button>
        )}
      </header>
      <div className="mt-6">
        {resource !== "users" && formCard}
        <section
          className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${resource === "users" ? "" : "mt-6"}`}
        >
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-bold text-slate-800">
              {resource === "leads"
                ? "Customer Leads"
                : resource === "users"
                  ? "รายชื่อผู้ใช้งานในระบบ"
                  : "รายการข้อมูลในระบบ"}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="admin-table min-w-200">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                <tr>
                  {config.columns.map(([, label]) => (
                    <th key={label} className="p-3 font-semibold">
                      {label}
                    </th>
                  ))}
                  <th className="p-3 text-right font-semibold">การจัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {rows.map((row) => (
                  <tr key={String(row.id)} className="hover:bg-slate-50/70">
                    {config.columns.map(([field]) => (
                      <td key={field} className="max-w-64 p-3">
                        {["status", "is_published", "is_active", "role"].includes(field) ? (
                          <span className={`inline-flex rounded px-2 py-1 font-bold ${badge(field, row[field])}`}>
                            {display(field, row[field])}
                          </span>
                        ) : (
                          <span className="wrap-break-word">
                            {field === "projects" && row.role === "SUPER_ADMIN"
                              ? "ทุกโครงการ"
                              : display(field, row[field])}
                          </span>
                        )}
                      </td>
                    ))}
                    <td className="whitespace-nowrap p-3 text-right">
                      {resource !== "leads" && (
                        <button
                          onClick={() => void edit(row)}
                          className="mr-3 font-bold text-brand-primary hover:underline"
                        >
                          แก้ไข
                        </button>
                      )}
                      <button
                        onClick={() => remove(String(row.id))}
                        className="font-bold text-rose-600 hover:underline"
                      >
                        ลบ
                      </button>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={config.columns.length + 1} className="p-12 text-center text-slate-400">
                      ยังไม่มีข้อมูลในระบบ
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {resource === "users" && isFormOpen && formCard && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:justify-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? "แก้ไขผู้ใช้งาน" : "เพิ่มผู้ใช้งานใหม่"}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) reset();
          }}
        >
          <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl">{formCard}</div>
        </div>
      )}
    </>
  );
}
