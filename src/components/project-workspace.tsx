"use client";

import { AdminFeedback, useAdminFeedback } from "@/components/admin-feedback";

import { BannerMediaUpload } from "@/components/banner-media-upload";
import { DashboardBarChart, DashboardDoughnutChart } from "@/components/dashboard-charts";
import { DashboardExport } from "@/components/dashboard-export";
import { DashboardPeriodFilter } from "@/components/dashboard-period-filter";
import { FileDropzone } from "@/components/file-dropzone";
import { HouseFloorplanEditor } from "@/components/house-floorplan-editor";

import { Input, Textarea, Select } from "@/components/ui/form-controls";
import { confirmDelete } from "@/lib/admin-alert";
/* eslint-disable @next/next/no-img-element */
/* eslint-disable react-hooks/set-state-in-effect */

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { coordinatesFromGoogleMaps } from "@/lib/map-coordinates";

type Section = "dashboard" | "house-types" | "facilities" | "promotions" | "news" | "contact" | "after-sales" | "leads";
type Field = {
  key: string;
  label: string;
  type?: "text" | "number" | "textarea" | "select" | "datetime" | "checkbox" | "email" | "tel" | "url";
  options?: [string, string][];
  required?: boolean;
};
type DataConfig = {
  resource: "house-types" | "facilities" | "promotions" | "news" | "leads";
  title: string;
  intro: string;
  fields: Field[];
  columns?: [string, string][];
  readOnlyCreate?: boolean;
};
type UploadedMedia = { id: string; name: string; mimeType: string; url: string };
const floorplanFileKey = (file: File) => `${file.name}-${file.size}-${file.lastModified}`;
type ProjectDashboard = {
  views: number;
  leads: number;
  averageDuration: number;
  houseTypeViews: Array<{ label: string; value: number }>;
  contentViews: Array<{ label: string; value: number }>;
  demographics: {
    ages: Array<{ label: string; value: number; percent: number }>;
    occupations: Array<{ label: string; value: number; percent: number }>;
    budgets: Array<{ label: string; value: number; percent: number }>;
  };
};
const configs: Partial<Record<Section, DataConfig>> = {
  "house-types": {
    resource: "house-types",
    title: "จัดการแบบบ้าน (House Types)",
    intro: "เพิ่ม แก้ไข และแสดงแบบบ้านของโครงการนี้",
    fields: [
      { key: "name", label: "ชื่อแบบบ้าน (TH)", required: true },
      { key: "name_en", label: "ชื่อแบบบ้าน (EN)" },
      { key: "bedrooms", label: "ห้องนอน", type: "number" },
      { key: "bathrooms", label: "ห้องน้ำ", type: "number" },
      { key: "usable_area_sqm", label: "พื้นที่ใช้สอย (ตร.ม.)", type: "number" },
      { key: "starting_price", label: "ราคาเริ่มต้น (บาท)", type: "number" },
      { key: "tour_360_url", label: "ลิงก์ภาพ 360 องศา", type: "url" },
      { key: "description", label: "รายละเอียดแบบบ้าน", type: "textarea" },
      { key: "description_en", label: "รายละเอียดแบบบ้าน (EN)", type: "textarea" },
    ],
    columns: [
      ["name", "ชื่อแบบบ้าน"],
      ["bedrooms", "ห้องนอน"],
      ["bathrooms", "ห้องน้ำ"],
      ["usable_area_sqm", "พื้นที่ใช้สอย"],
      ["starting_price", "ราคาเริ่มต้น"],
    ],
  },
  facilities: {
    resource: "facilities",
    title: "จัดการสิ่งอำนวยความสะดวก",
    intro: "บันทึกไฮไลท์และส่วนกลางของโครงการนี้",
    fields: [
      { key: "name", label: "ชื่อสิ่งอำนวยความสะดวก (TH)", required: true },
      { key: "name_en", label: "ชื่อสิ่งอำนวยความสะดวก (EN)" },
      { key: "description", label: "รายละเอียด", type: "textarea" },
      { key: "description_en", label: "รายละเอียด (EN)", type: "textarea" },
    ],
    columns: [
      ["name", "สิ่งอำนวยความสะดวก"],
      ["description", "รายละเอียด"],
    ],
  },
  promotions: {
    resource: "promotions",
    title: "จัดการข้อมูลโปรโมชั่น",
    intro: "กำหนดแคมเปญสำหรับโครงการนี้",
    fields: [
      { key: "title", label: "หัวข้อโปรโมชั่น (TH)", required: true },
      { key: "title_en", label: "หัวข้อโปรโมชั่น (EN)" },
      { key: "starts_at", label: "วันเริ่ม", type: "datetime" },
      { key: "ends_at", label: "วันสิ้นสุด", type: "datetime" },
      { key: "body", label: "รายละเอียด", type: "textarea" },
      { key: "body_en", label: "รายละเอียด (EN)", type: "textarea" },
      { key: "is_published", label: "แสดงผลทันที", type: "checkbox" },
    ],
    columns: [
      ["title", "หัวข้อโปรโมชั่น"],
      ["media_count", "รูปภาพ"],
      ["starts_at", "วันเริ่ม"],
      ["ends_at", "วันสิ้นสุด"],
      ["is_published", "สถานะ"],
    ],
  },
  news: {
    resource: "news",
    title: "จัดการข้อมูลข่าวสาร",
    intro: "สร้างข่าวประชาสัมพันธ์หรือกิจกรรมของโครงการนี้",
    fields: [
      {
        key: "category",
        label: "หมวดหมู่",
        type: "select",
        required: true,
        options: [
          ["NEWS", "ข่าวประชาสัมพันธ์"],
          ["EVENT", "กิจกรรม"],
        ],
      },
      { key: "title", label: "หัวข้อข่าวสาร (TH)", required: true },
      { key: "title_en", label: "หัวข้อข่าวสาร (EN)" },
      { key: "published_at", label: "วันเผยแพร่", type: "datetime" },
      { key: "body", label: "เนื้อหาแบบย่อ", type: "textarea" },
      { key: "body_en", label: "เนื้อหาแบบย่อ (EN)", type: "textarea" },
      { key: "is_published", label: "เผยแพร่ข่าวสารนี้", type: "checkbox" },
    ],
    columns: [
      ["category", "หมวดหมู่"],
      ["title", "หัวข้อข่าวสาร"],
      ["media_count", "รูปภาพ"],
      ["published_at", "วันเผยแพร่"],
      ["is_published", "สถานะ"],
    ],
  },
  leads: {
    resource: "leads",
    title: "รายชื่อผู้ลงทะเบียนรับสิทธิ์",
    intro: "ติดตามผลลูกค้าที่สนใจโครงการนี้",
    fields: [],
    readOnlyCreate: true,
  },
};
const settingFields: Record<"contact" | "after-sales", Field[]> = {
  contact: [
    { key: "phone", label: "เบอร์โทรศัพท์โครงการ", type: "tel" },
    { key: "email", label: "อีเมลโครงการ", type: "email" },
    { key: "facebook_url", label: "ลิงก์ Facebook" },
    { key: "line_url", label: "ลิงก์ LINE / LINE OA" },
    { key: "map_url", label: "Google Maps URL หรือ Embed", type: "text" },
    { key: "virtual_tour_url", label: "ลิงก์ Map 3D / Virtual Tour", type: "text" },
    { key: "latitude", label: "ละติจูด (Latitude)", type: "number" },
    { key: "longitude", label: "ลองจิจูด (Longitude)", type: "number" },
  ],
  "after-sales": [
    { key: "care_warranty", label: "การรับประกันหลังขาย", type: "textarea" },
    { key: "care_maintenance", label: "คู่มือการอยู่อาศัย", type: "textarea" },
    { key: "care_common_area", label: "นิติบุคคล & พื้นที่ส่วนกลาง", type: "textarea" },
  ],
};
function empty(fields: Field[]) {
  return Object.fromEntries(fields.map((field) => [field.key, field.type === "checkbox" ? false : ""]));
}
function valueForInput(field: Field, value: unknown) {
  if (field.type === "datetime" && value) {
    const date = new Date(String(value));
    return Number.isNaN(date.valueOf()) ? "" : date.toISOString().slice(0, 16);
  }
  return value ?? (field.type === "checkbox" ? false : "");
}

function tableValue(field: string, value: unknown) {
  if (field === "media_count") return `${Number(value ?? 0).toLocaleString("th-TH")} รูป`;
  if (field === "is_published") return value === true || value === 1 ? "เผยแพร่" : "แบบร่าง";
  if (field === "category") return value === "EVENT" ? "กิจกรรม" : "ข่าวสาร";
  if (field === "starting_price")
    return value === null || value === "" ? "สอบถามราคา" : `${Number(value).toLocaleString("th-TH")} บาท`;
  if (field === "usable_area_sqm") return value ? `${Number(value).toLocaleString("th-TH")} ตร.ม.` : "-";
  if (field.endsWith("_at")) return value ? leadDate(value) : "-";
  return value === null || value === "" || value === undefined ? "-" : String(value);
}

function leadDate(value: unknown, includeTime = false) {
  if (!value) return "-";
  const date = new Date(String(value));
  if (Number.isNaN(date.valueOf())) return String(value);
  return new Intl.DateTimeFormat("th-TH", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

function leadContactTime(value: unknown) {
  if (!value) return "-";
  const date = new Date(String(value));
  if (Number.isNaN(date.valueOf())) return String(value).slice(0, 5);
  return `${date.toISOString().slice(11, 16)} น.`;
}

export function ProjectWorkspace({
  projectId,
  projectName,
  section,
  embedded = false,
  dashboard,
  analytics,
  period,
}: {
  projectId: string;
  projectName: string;
  section: Section;
  embedded?: boolean;
  dashboard?: ProjectDashboard;
  analytics?:
    { status: "ready"; sources: Array<{ label: string; value: number }> } | { status: "unconfigured" | "error" };
  period?: { month: number | "all"; year: number; currentMonth: number; currentYear: number };
}) {
  const dataConfig = configs[section];
  const settingMode = section === "contact" || section === "after-sales";
  const fields = useMemo(
    () => (settingMode ? settingFields[section] : (dataConfig?.fields ?? [])),
    [dataConfig, section, settingMode],
  );
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [form, setForm] = useState<Record<string, unknown>>(() => empty(fields));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [message, setMessage] = useAdminFeedback();
  const [busy, setBusy] = useState(false);
  const [houseTypeImage, setHouseTypeImage] = useState<File | null>(null);
  const [existingHouseTypeImage, setExistingHouseTypeImage] = useState<string | null>(null);
  const [houseTypeFloorplans, setHouseTypeFloorplans] = useState<File[]>([]);
  const [existingHouseTypeFloorplans, setExistingHouseTypeFloorplans] = useState<UploadedMedia[]>([]);
  const [floorplanDescriptions, setFloorplanDescriptions] = useState<Record<string, string>>({});
  const [pendingFloorplanDescriptions, setPendingFloorplanDescriptions] = useState<Record<string, string>>({});
  const [contentMediaFiles, setContentMediaFiles] = useState<File[]>([]);
  const [contentMedia, setContentMedia] = useState<UploadedMedia[]>([]);
  const load = useCallback(async () => {
    if (section === "dashboard") {
      return;
    }
    if (settingMode) {
      const response = await fetch(`/api/admin/project-settings?projectId=${projectId}`);
      const data = await response.json();
      setForm(Object.fromEntries(fields.map((field) => [field.key, valueForInput(field, data.settings?.[field.key])])));
      return;
    }
    const response = await fetch(`/api/admin/${dataConfig?.resource}`);
    const data = await response.json();
    setRows((data.rows ?? []).filter((row: Record<string, unknown>) => row.project_id === projectId));
  }, [dataConfig?.resource, fields, projectId, section, settingMode]);
  // The requested records are retrieved asynchronously when the selected menu changes.
  useEffect(() => {
    void load();
  }, [load]);
  const setField = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }));
  const updateHouseFloorplanFiles = (files: File[]) => {
    setHouseTypeFloorplans(files);
    setPendingFloorplanDescriptions((current) =>
      Object.fromEntries(files.map((file) => [floorplanFileKey(file), current[floorplanFileKey(file)] ?? ""])),
    );
  };
  const setMapUrl = (value: string) => {
    const coordinates = coordinatesFromGoogleMaps(value);
    setForm((current) => ({
      ...current,
      map_url: value,
      ...(coordinates ? { latitude: String(coordinates.latitude), longitude: String(coordinates.longitude) } : {}),
    }));
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    if (settingMode) {
      try {
        const response = await fetch("/api/admin/project-settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, project_id: projectId }),
        });
        const result = await response.json();
        if (!response.ok) {
          setMessage(result.message ?? "บันทึกไม่สำเร็จ");
          return;
        }
        setMessage(
          section === "after-sales" ? "บันทึกข้อมูลบริการหลังการขายเรียบร้อย" : "บันทึกข้อมูลติดต่อและแผนที่เรียบร้อย",
          "success",
        );
        await load();
      } catch {
        setMessage("ไม่สามารถเชื่อมต่อระบบบันทึกข้อมูลได้ กรุณาลองอีกครั้ง");
      } finally {
        setBusy(false);
      }
      return;
    }
    const response = await fetch(`/api/admin/${dataConfig?.resource}`, {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editingId ? { ...form, id: editingId, project_id: projectId } : { ...form, project_id: projectId },
      ),
    }).catch(() => null);
    const result = await response?.json().catch(() => null);
    if (!response?.ok || !result) {
      setMessage(result?.message ?? "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง");
      setBusy(false);
      return;
    }
    const savedId = editingId ?? String(result.id ?? "");
    if (!editingId && savedId) setEditingId(savedId);
    if (section === "house-types" && savedId) {
      if (houseTypeImage) {
        const upload = new FormData();
        upload.set("entityType", "house-types");
        upload.set("entityId", savedId);
        upload.set("mediaKind", "cover");
        upload.set("file", houseTypeImage);
        const imageResponse = await fetch("/api/admin/media", { method: "POST", body: upload });
        if (!imageResponse.ok) {
          const imageResult = await imageResponse.json();
          setMessage(imageResult.message ?? "บันทึกแบบบ้านแล้ว แต่อัปโหลดภาพแบบบ้านไม่สำเร็จ");
          setBusy(false);
          return;
        }
      }
      const floorplanItems = existingHouseTypeFloorplans.map((item) => ({
        mediaId: item.id,
        description: floorplanDescriptions[item.id] ?? "",
      }));
      for (const file of houseTypeFloorplans) {
        const upload = new FormData();
        upload.set("entityType", "house-types");
        upload.set("entityId", savedId);
        upload.set("mediaKind", "floorplan");
        upload.set("file", file);
        const imageResponse = await fetch("/api/admin/media", { method: "POST", body: upload });
        const imageResult = await imageResponse.json();
        if (!imageResponse.ok) {
          setMessage(imageResult.message ?? "บันทึกแบบบ้านแล้ว แต่อัปโหลด Floor Plan ไม่สำเร็จ");
          setBusy(false);
          return;
        }
        floorplanItems.push({
          mediaId: String(imageResult.id),
          description: pendingFloorplanDescriptions[floorplanFileKey(file)] ?? "",
        });
      }
      const floorplanResponse = await fetch("/api/admin/house-floorplans", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ houseTypeId: savedId, data: { items: floorplanItems } }),
      });
      if (!floorplanResponse.ok) {
        const floorplanResult = await floorplanResponse.json();
        setMessage(floorplanResult.message ?? "บันทึกคำอธิบาย Floor Plan ไม่สำเร็จ");
        setBusy(false);
        return;
      }
    }
    if ((section === "promotions" || section === "news" || section === "facilities") && savedId) {
      setEditingId(savedId);
      for (const file of contentMediaFiles) {
        const upload = new FormData();
        upload.set("entityType", section);
        upload.set("entityId", savedId);
        upload.set("mediaKind", "gallery");
        upload.set("file", file);
        const imageResponse = await fetch("/api/admin/media", { method: "POST", body: upload });
        if (!imageResponse.ok) {
          const imageResult = await imageResponse.json();
          setMessage(imageResult.message ?? "บันทึกข้อมูลแล้ว แต่อัปโหลดรูปภาพไม่สำเร็จ");
          setBusy(false);
          return;
        }
        setContentMediaFiles((files) => files.filter((pending) => pending !== file));
      }
    }
    setMessage("บันทึกข้อมูลเรียบร้อย", "success");
    setBusy(false);
    setHouseTypeImage(null);
    setExistingHouseTypeImage(null);
    setHouseTypeFloorplans([]);
    setExistingHouseTypeFloorplans([]);
    setFloorplanDescriptions({});
    setPendingFloorplanDescriptions({});
    setContentMediaFiles([]);
    setContentMedia([]);
    if (!settingMode) {
      setEditingId(null);
      setForm(empty(fields));
      setEditorOpen(false);
    }
    await load();
  };
  const edit = async (row: Record<string, unknown>) => {
    setEditingId(String(row.id));
    setForm(
      Object.fromEntries(
        fields.map((field) => [
          field.key,
          field.type === "checkbox" ? Boolean(row[field.key]) : valueForInput(field, row[field.key]),
        ]),
      ),
    );
    setHouseTypeImage(null);
    setHouseTypeFloorplans([]);
    setFloorplanDescriptions({});
    setPendingFloorplanDescriptions({});
    setContentMediaFiles([]);
    if (section === "house-types") {
      const [imageResponse, floorplanResponse, floorplanCopyResponse] = await Promise.all([
        fetch(`/api/admin/media?entityType=house-types&entityId=${row.id}&mediaKind=cover&list=1`),
        fetch(`/api/admin/media?entityType=house-types&entityId=${row.id}&mediaKind=floorplan&list=1`),
        fetch(`/api/admin/house-floorplans?houseTypeId=${row.id}`),
      ]);
      const imageData = imageResponse.ok ? await imageResponse.json() : { rows: [] };
      const floorplanData = floorplanResponse.ok ? await floorplanResponse.json() : { rows: [] };
      const floorplanCopy = floorplanCopyResponse.ok ? await floorplanCopyResponse.json() : { data: { items: [] } };
      setExistingHouseTypeImage(imageData.rows?.[0]?.url ?? null);
      setExistingHouseTypeFloorplans(floorplanData.rows ?? []);
      setFloorplanDescriptions(
        Object.fromEntries(
          (floorplanCopy.data?.items ?? []).map((item: { mediaId: string; description: string }) => [
            item.mediaId,
            item.description,
          ]),
        ),
      );
    }
    if (section === "promotions" || section === "news" || section === "facilities") {
      const response = await fetch(
        `/api/admin/media?entityType=${section}&entityId=${row.id}&mediaKind=gallery&list=1`,
      );
      const data = response.ok ? await response.json() : { rows: [] };
      setContentMedia(data.rows ?? []);
    } else {
      setContentMedia([]);
    }
    setEditorOpen(true);
  };
  const startCreate = () => {
    setEditingId(null);
    setForm(empty(fields));
    setHouseTypeImage(null);
    setExistingHouseTypeImage(null);
    setHouseTypeFloorplans([]);
    setExistingHouseTypeFloorplans([]);
    setFloorplanDescriptions({});
    setPendingFloorplanDescriptions({});
    setContentMediaFiles([]);
    setContentMedia([]);
    setMessage("");
    setEditorOpen(true);
  };
  const closeEditor = () => {
    if (busy) return;
    setEditorOpen(false);
    setEditingId(null);
    setForm(empty(fields));
    setHouseTypeImage(null);
    setExistingHouseTypeImage(null);
    setHouseTypeFloorplans([]);
    setExistingHouseTypeFloorplans([]);
    setFloorplanDescriptions({});
    setPendingFloorplanDescriptions({});
    setContentMediaFiles([]);
    setContentMedia([]);
  };
  const removeContentMedia = async (id: string) => {
    if (!editingId || (section !== "promotions" && section !== "news" && section !== "facilities")) return;
    if (!(await confirmDelete("ต้องการลบรูปภาพนี้ใช่หรือไม่?", "ยืนยันการลบรูปภาพ"))) return;
    const response = await fetch(
      `/api/admin/media?entityType=${section}&entityId=${editingId}&mediaKind=gallery&mediaId=${id}`,
      { method: "DELETE" },
    );
    if (response.ok) {
      setContentMedia((items) => items.filter((item) => item.id !== id));
      setMessage("ลบรูปภาพเรียบร้อย", "success");
    } else setMessage("ลบรูปภาพไม่สำเร็จ");
  };
  const removeHouseFloorplan = async (id: string) => {
    if (!editingId || section !== "house-types") return;
    if (!(await confirmDelete("ต้องการลบ Floor Plan รูปนี้ใช่หรือไม่?", "ยืนยันการลบ Floor Plan"))) return;
    const response = await fetch(
      `/api/admin/media?entityType=house-types&entityId=${editingId}&mediaKind=floorplan&mediaId=${id}`,
      { method: "DELETE" },
    );
    if (response.ok) {
      const nextItems = existingHouseTypeFloorplans.filter((item) => item.id !== id);
      const copyResponse = await fetch("/api/admin/house-floorplans", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          houseTypeId: editingId,
          data: {
            items: nextItems.map((item) => ({
              mediaId: item.id,
              description: floorplanDescriptions[item.id] ?? "",
            })),
          },
        }),
      });
      setExistingHouseTypeFloorplans(nextItems);
      setFloorplanDescriptions((items) => Object.fromEntries(Object.entries(items).filter(([key]) => key !== id)));
      setMessage(
        copyResponse.ok ? "ลบ Floor Plan เรียบร้อย" : "ลบรูปแล้ว แต่บันทึกคำอธิบาย Floor Plan ไม่สำเร็จ",
        copyResponse.ok ? "success" : "error",
      );
    } else setMessage("ลบ Floor Plan ไม่สำเร็จ");
  };
  const removeFacility = async (row: Record<string, unknown>) => {
    if (busy || section !== "facilities") return;
    if (
      !(await confirmDelete(
        `ต้องการลบ “${String(row.name ?? "สิ่งอำนวยความสะดวก")}” พร้อมรูปภาพทั้งหมดใช่หรือไม่?`,
        "ยืนยันการลบสิ่งอำนวยความสะดวก",
      ))
    )
      return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/facilities", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "ลบไม่สำเร็จ");
      setRows((items) => items.filter((item) => item.id !== row.id));
      setMessage("ลบสิ่งอำนวยความสะดวกเรียบร้อยแล้ว", "success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ลบไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  };
  if (section === "dashboard") {
    const months = [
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
    const periodLabel = period
      ? `${period.month === "all" ? "ทั้งปี" : months[period.month - 1]} ${period.year + 543}`
      : "ข้อมูลสะสม";
    const summary = dashboard ?? {
      views: 0,
      leads: 0,
      averageDuration: 0,
      houseTypeViews: [],
      contentViews: [],
      demographics: { ages: [], occupations: [], budgets: [] },
    };
    const duration = `${String(Math.floor(summary.averageDuration / 60)).padStart(2, "0")}:${String(
      summary.averageDuration % 60,
    ).padStart(2, "0")}`;
    const demographicPanels = [
      { title: "ช่วงอายุผู้ใช้งาน", icon: "fa-user-clock", rows: summary.demographics.ages },
      { title: "อาชีพผู้ใช้งาน", icon: "fa-briefcase", rows: summary.demographics.occupations },
      { title: "งบประมาณรวม", icon: "fa-wallet", rows: summary.demographics.budgets },
    ];
    return (
      <>
        <header className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex rounded-full bg-brand-accent-soft px-3 py-1 text-xs font-bold tracking-[0.16em] text-brand-primary">
              DASHBOARD HP
            </p>
            <h1 className="mt-2 text-xl font-bold text-slate-800">{projectName}</h1>
            <p className="mt-1 text-sm text-slate-500">ภาพรวมข้อมูลเฉพาะโครงการ</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {period && (
              <DashboardPeriodFilter
                {...period}
                months={months}
                years={Array.from({ length: 4 }, (_, index) => period.currentYear - index)}
              />
            )}
            <DashboardExport
              title={`Dashboard HP · ${projectName}`}
              periodLabel={periodLabel}
              fileStem={`mida-dashboard-hp-${projectId}`}
              metrics={[
                { label: "จำนวนการเข้าชม", value: summary.views.toLocaleString("th-TH"), unit: "ครั้ง" },
                { label: "จำนวนการลงทะเบียน", value: summary.leads.toLocaleString("th-TH"), unit: "รายชื่อ" },
                { label: "ข้อมูลเฉลี่ยเวลาเข้าชม", value: duration, unit: "นาที:วินาที" },
              ]}
              sections={[
                { title: "จำนวนการเข้าชมแบบบ้าน", rows: summary.houseTypeViews },
                ...(analytics?.status === "ready"
                  ? [{ title: "ช่องทางที่ผู้เข้าชมโครงการมาจาก", rows: analytics.sources }]
                  : []),
                { title: "ข้อมูลที่ผู้ใช้งานเข้าชมแต่ละหัวข้อ", rows: summary.contentViews },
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
          </div>
        </header>

        <div className="mt-6 grid gap-6 xl:grid-cols-[18rem_1fr]">
          <aside className="grid gap-4 sm:grid-cols-3 xl:grid-cols-1">
            {[
              ["จำนวนการเข้าชม", summary.views.toLocaleString("th-TH"), "ครั้ง", "fa-chart-line", "text-brand-primary"],
              [
                "จำนวนการลงทะเบียน",
                summary.leads.toLocaleString("th-TH"),
                "รายชื่อ",
                "fa-user-pen",
                "text-emerald-700",
              ],
              ["ข้อมูลเฉลี่ยเวลาเข้าชม", duration, "นาที:วินาที", "fa-clock", "text-brand-primary"],
            ].map(([label, value, unit, icon, tone]) => (
              <section
                key={label}
                className="relative overflow-hidden rounded-2xl border border-brand-primary/15 bg-linear-to-br from-brand-soft via-white to-brand-accent-soft/60 p-5 shadow-admin-highlight"
              >
                <i
                  className={`fa-solid ${icon} absolute right-5 top-5 text-lg text-brand-accent/70`}
                  aria-hidden="true"
                />
                <p className="border-l-4 border-brand-accent pl-2 text-xs font-bold text-brand-primary">{label}</p>
                <p className={`mt-2 text-2xl font-bold ${tone}`}>
                  {value} <span className="text-xs font-normal text-slate-500">{unit}</span>
                </p>
              </section>
            ))}
          </aside>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-admin-card">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-brand-primary">
                <i className="fa-solid fa-house text-brand-accent" /> จำนวนการเข้าชมแบบบ้าน
              </h2>
              <div className="mt-4 rounded-xl bg-brand-muted p-3">
                <DashboardBarChart
                  labels={summary.houseTypeViews.map((item) => item.label)}
                  values={summary.houseTypeViews.map((item) => item.value)}
                  label="จำนวนการเข้าชม"
                />
              </div>
              <p className="mt-3 text-xs text-slate-500">นับเมื่อผู้ใช้เปิดดูแบบบ้านในหน้าโครงการ</p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-admin-card">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-brand-primary">
                <i className="fa-solid fa-share-nodes text-brand-accent" /> ช่องทางที่ผู้เข้าชมโครงการมาจาก
              </h2>
              <div className="mt-4 rounded-xl bg-brand-muted p-3">
                <DashboardDoughnutChart
                  labels={analytics?.status === "ready" ? analytics.sources.map((source) => source.label) : []}
                  values={analytics?.status === "ready" ? analytics.sources.map((source) => source.value) : []}
                  emptyLabel={
                    analytics?.status === "error"
                      ? "ไม่สามารถดึงข้อมูล GA4"
                      : analytics?.status === "unconfigured"
                        ? "ยังไม่ได้ตั้งค่า GA4"
                        : "ยังไม่มีข้อมูล"
                  }
                />
              </div>
              <p className="mt-3 text-xs text-slate-500">
                จำนวนครั้งที่ดูหน้าโครงการ แยกตามแหล่งที่มาของเซสชัน · {periodLabel} · GA4
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-admin-card md:col-span-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-brand-primary">
                <i className="fa-solid fa-bars-progress text-brand-accent" /> ข้อมูลที่ผู้ใช้งานเข้าชมแต่ละหัวข้อ
              </h2>
              <div className="mt-4 rounded-xl bg-brand-muted p-3">
                <DashboardBarChart
                  labels={summary.contentViews.map((item) => item.label)}
                  values={summary.contentViews.map((item) => item.value)}
                  label="ยอดคลิกเข้าชม"
                  horizontal
                />
              </div>
              <p className="mt-3 text-xs text-slate-500">อ้างอิงจาก URL ที่ระบบบันทึกการเข้าชมไว้</p>
            </section>
          </div>
        </div>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-admin-card">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-brand-primary">
            <i className="fa-solid fa-id-card-clip text-brand-accent" /> ข้อมูลเชิงลึก Demographics (เฉพาะโครงการ)
          </h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {demographicPanels.map((panel) => (
              <section key={panel.title} className="rounded-xl bg-brand-muted p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-slate-700">
                  <i className={`fa-solid ${panel.icon} text-brand-accent`} /> {panel.title}
                </p>
                {panel.rows.length ? (
                  <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
                    {panel.rows.map((row) => (
                      <li key={row.label} className="flex justify-between gap-3">
                        <span className="truncate">{row.label}</span>
                        <b className="shrink-0 text-brand-primary">{row.percent}%</b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-slate-400">รอข้อมูลจากแบบฟอร์มลงทะเบียน</p>
                )}
              </section>
            ))}
          </div>
        </section>
      </>
    );
  }
  const title =
    section === "after-sales"
      ? "บริการหลังการขาย (Mida Care)"
      : settingMode
        ? "จัดการข้อมูลติดต่อ & แผนที่"
        : (dataConfig?.title ?? "");
  const intro =
    section === "after-sales"
      ? "แก้ไขข้อมูลบริการที่จะแสดงเป็นปุ่มบนหน้าโครงการ"
      : settingMode
        ? "ตั้งค่าเบอร์โทร อีเมล และแผนที่ของโครงการ"
        : (dataConfig?.intro ?? "");
  if (section === "leads")
    return (
      <>
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-brand-primary">{projectName}</p>
            <h1 className="mt-1 text-xl font-bold text-slate-800">รายชื่อผู้ลงทะเบียนสนใจโครงการ (Customer Leads)</h1>
            <p className="mt-1 text-sm text-slate-500">ข้อมูลสำคัญจากแบบฟอร์มรับข้อเสนอพิเศษของโครงการนี้</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/admin/leads?format=csv&projectId=${projectId}`}
              className="rounded-lg border border-emerald-600 px-4 py-2 text-sm font-bold text-emerald-700 transition hover:bg-emerald-50"
            >
              <i className="fa-solid fa-file-csv mr-2" aria-hidden="true" />
              Export CSV
            </a>
            <a
              href={`/api/admin/leads?format=excel&projectId=${projectId}`}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700"
            >
              <i className="fa-solid fa-file-excel mr-2" aria-hidden="true" />
              Export Excel
            </a>
          </div>
        </header>
        <AdminFeedback notice={message} />
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="admin-table min-w-330">
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-4">ชื่อ-นามสกุล</th>
                  <th className="px-4 py-4">เบอร์โทรศัพท์</th>
                  <th className="px-4 py-4">ช่วงอายุ</th>
                  <th className="px-4 py-4">อาชีพ</th>
                  <th className="px-4 py-4">จังหวัด</th>
                  <th className="px-4 py-4">เขต / อำเภอ</th>
                  <th className="px-4 py-4">งบประมาณ</th>
                  <th className="px-4 py-4">วันที่สะดวกให้ติดต่อกลับ</th>
                  <th className="px-4 py-4">ช่วงเวลาที่สะดวก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {rows.map((row) => (
                  <tr key={String(row.id)} className="align-top hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-4 font-bold text-slate-800">{String(row.name ?? "-")}</td>
                    <td className="whitespace-nowrap px-4 py-4">{String(row.phone ?? "-")}</td>
                    <td className="whitespace-nowrap px-4 py-4">{String(row.age_range ?? "-")}</td>
                    <td className="whitespace-nowrap px-4 py-4">{String(row.occupation ?? "-")}</td>
                    <td className="whitespace-nowrap px-4 py-4">{String(row.province ?? "-")}</td>
                    <td className="whitespace-nowrap px-4 py-4">{String(row.district ?? "-")}</td>
                    <td className="whitespace-nowrap px-4 py-4">{String(row.budget ?? "-")}</td>
                    <td className="whitespace-nowrap px-4 py-4">{leadDate(row.preferred_contact_date)}</td>
                    <td className="whitespace-nowrap px-4 py-4">{leadContactTime(row.preferred_contact_time)}</td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                      ยังไม่มีผู้ลงทะเบียนในโครงการนี้
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  if (!settingMode && dataConfig)
    return (
      <>
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-brand-primary">{projectName}</p>
            <h1 className="mt-1 text-xl font-bold text-slate-800">{dataConfig.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{dataConfig.intro}</p>
          </div>
          <button type="button" onClick={startCreate} className="admin-button-primary">
            <i className="fa-solid fa-circle-plus mr-2" />
            เพิ่มข้อมูลใหม่
          </button>
        </header>

        <AdminFeedback notice={message} />

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-bold text-slate-800">รายการข้อมูล</h2>
              <p className="mt-1 text-xs text-slate-400">ทั้งหมด {rows.length.toLocaleString("th-TH")} รายการ</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="admin-table min-w-220">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                <tr>
                  {dataConfig.columns?.map(([, label]) => (
                    <th key={label} className="px-4 py-4">
                      {label}
                    </th>
                  ))}
                  <th className="px-4 py-4 text-right">การจัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {rows.map((row) => (
                  <tr key={String(row.id)} className="align-top transition hover:bg-slate-50/80">
                    {dataConfig.columns?.map(([field]) => (
                      <td key={field} className="max-w-88 px-4 py-4">
                        {field === "is_published" || field === "category" ? (
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                              field === "is_published"
                                ? row[field] === true || row[field] === 1
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-100 text-slate-500"
                                : row[field] === "EVENT"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-brand-soft text-brand-primary"
                            }`}
                          >
                            {tableValue(field, row[field])}
                          </span>
                        ) : (
                          <span className={field === "name" || field === "title" ? "font-bold text-slate-800" : ""}>
                            {tableValue(field, row[field])}
                          </span>
                        )}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => void edit(row)}
                        className="rounded-lg border border-brand-primary/20 px-3 py-2 text-xs font-bold text-brand-primary transition hover:bg-brand-soft"
                      >
                        <i className="fa-solid fa-pen-to-square mr-1.5" />
                        แก้ไข
                      </button>
                      {section === "facilities" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void removeFacility(row)}
                          className="ml-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          <i className="fa-solid fa-trash mr-1.5" aria-hidden="true" />
                          ลบ
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td
                      colSpan={(dataConfig.columns?.length ?? 0) + 1}
                      className="px-4 py-16 text-center text-slate-400"
                    >
                      <i className="fa-regular fa-folder-open mb-3 block text-3xl" />
                      ยังไม่มีข้อมูล กด “เพิ่มข้อมูลใหม่” เพื่อเริ่มต้น
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {editorOpen && (
          <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-brand-overlay/65 p-4 backdrop-blur-sm">
            <form
              onSubmit={save}
              role="dialog"
              aria-modal="true"
              aria-label={editingId ? `แก้ไข ${dataConfig.title}` : `เพิ่ม ${dataConfig.title}`}
              className={`my-8 w-full rounded-2xl bg-white shadow-2xl ${section === "house-types" ? "max-w-6xl" : "max-w-3xl"}`}
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 md:px-6">
                <div>
                  <p className="text-xs font-bold tracking-widest text-brand-primary">{projectName}</p>
                  <h2 className="mt-1 text-lg font-bold text-slate-800">
                    {editingId ? "แก้ไขข้อมูล" : "เพิ่มข้อมูลใหม่"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeEditor}
                  aria-label="ปิดหน้าต่าง"
                  className="grid size-9 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>

              <div className="max-h-[70vh] overflow-y-auto px-5 py-5 md:px-6">
                <div className="grid gap-4 md:grid-cols-2">
                  {fields.map((field) => (
                    <label
                      key={field.key}
                      className={`text-sm font-semibold text-slate-700 ${field.type === "textarea" ? "md:col-span-2" : ""}`}
                    >
                      {field.type === "checkbox" ? (
                        <span className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-3">
                          <Input
                            type="checkbox"
                            checked={Boolean(form[field.key])}
                            onChange={(event) => setField(field.key, event.target.checked)}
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
                              value={String(form[field.key] ?? "")}
                              onChange={(event) => setField(field.key, event.target.value)}
                              className="min-h-28"
                            />
                          ) : field.type === "select" ? (
                            <Select
                              required={field.required}
                              value={String(form[field.key] ?? "")}
                              onChange={(event) => setField(field.key, event.target.value)}
                            >
                              {field.options?.map(([value, label]) => (
                                <option key={value} value={value}>
                                  {label}
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <Input
                              required={field.required}
                              name={field.key}
                              {...(field.type === "email" ? { maxLength: 190 } : {})}
                              type={field.type === "datetime" ? "datetime-local" : (field.type ?? "text")}
                              value={String(form[field.key] ?? "")}
                              onChange={(event) => setField(field.key, event.target.value)}
                            />
                          )}
                        </>
                      )}
                    </label>
                  ))}
                </div>

                {section === "house-types" && (
                  <div className="mt-5 grid gap-6">
                    <div className="max-w-full">
                      <p className="text-sm font-semibold text-slate-700">ภาพแบบบ้าน</p>
                      <FileDropzone
                        imageSizeHint="1600 × 900 พิกเซล (16:9)"
                        title="ลากและวางภาพแบบบ้านที่นี่"
                        hint="JPG, PNG, WEBP · ไม่เกิน 5 MB"
                        accept="image/jpeg,image/png,image/webp"
                        fileName={houseTypeImage?.name}
                        file={houseTypeImage}
                        onFilesChange={(files) => setHouseTypeImage(files[0] ?? null)}
                        className="mt-2 min-h-32 overflow-hidden"
                        preview={
                          existingHouseTypeImage && !houseTypeImage ? (
                            <img
                              src={existingHouseTypeImage}
                              alt="ภาพแบบบ้านปัจจุบัน"
                              className="mb-3 h-28 max-w-full rounded-lg object-contain"
                            />
                          ) : undefined
                        }
                      />
                    </div>
                    <HouseFloorplanEditor
                      media={existingHouseTypeFloorplans}
                      files={houseTypeFloorplans}
                      descriptions={floorplanDescriptions}
                      pendingDescriptions={pendingFloorplanDescriptions}
                      disabled={busy}
                      onFilesChange={updateHouseFloorplanFiles}
                      onDescriptionChange={(id, value) =>
                        setFloorplanDescriptions((current) => ({ ...current, [id]: value }))
                      }
                      onPendingDescriptionChange={(key, value) =>
                        setPendingFloorplanDescriptions((current) => ({ ...current, [key]: value }))
                      }
                      onRemove={removeHouseFloorplan}
                    />
                  </div>
                )}
                {(section === "promotions" || section === "news" || section === "facilities") && (
                  <div className="mt-5">
                    <BannerMediaUpload
                      imageSizeHint={section === "facilities" ? "1600 × 900 พิกเซล (16:9)" : "1600 × 800 พิกเซล (2:1)"}
                      title={section === "facilities" ? "รูปภาพสิ่งอำนวยความสะดวก" : "รูปภาพประกอบข่าวสาร / โปรโมชั่น"}
                      allowVideo={false}
                      media={contentMedia}
                      files={contentMediaFiles}
                      onFilesChange={setContentMediaFiles}
                      onRemove={removeContentMedia}
                      disabled={busy}
                    />
                    <p className="mt-2 text-xs text-slate-500">
                      {section === "facilities"
                        ? "เพิ่มได้หลายรูปต่อรายการ รูปทั้งหมดจะแสดงในส่วนสิ่งอำนวยความสะดวกของโครงการ"
                        : "รูปแรกใช้เป็นภาพหน้าปกในการ์ดหน้าแรก ส่วนรูปทั้งหมดดูได้จากหน้าของโครงการ"}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 px-5 py-4 md:px-6">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button disabled={busy} className="admin-button-primary">
                  <i className="fa-solid fa-floppy-disk mr-2" />
                  {busy ? "กำลังบันทึก..." : editingId ? "บันทึกการแก้ไข" : "เพิ่มข้อมูล"}
                </button>
              </div>
            </form>
          </div>
        )}
      </>
    );
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-bold tracking-[0.16em] text-brand-primary">{projectName}</p>
          <h1 className="mt-1 text-xl font-bold text-slate-800">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{intro}</p>
        </div>
      </header>
      <div className={`mt-6 grid gap-6 ${settingMode ? "" : "xl:grid-cols-[minmax(0,1fr)_22rem]"}`}>
        <form onSubmit={save} className="admin-card">
          <h2 className="border-b border-slate-100 pb-4 text-base font-bold text-slate-800">
            {editingId
              ? "แก้ไขข้อมูล"
              : settingMode
                ? "ตั้งค่าข้อมูล"
                : dataConfig?.readOnlyCreate
                  ? "บันทึกสถานะ Lead"
                  : "เพิ่มข้อมูล"}
          </h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {fields.map((field) => (
              <label
                key={field.key}
                className={`text-sm font-semibold text-slate-700 ${field.type === "textarea" ? "md:col-span-2" : ""}`}
              >
                {field.type === "checkbox" ? (
                  <span className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-3">
                    <Input
                      type="checkbox"
                      checked={Boolean(form[field.key])}
                      onChange={(event) => setField(field.key, event.target.checked)}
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
                        value={String(form[field.key] ?? "")}
                        onChange={(event) => setField(field.key, event.target.value)}
                        className="min-h-28"
                      />
                    ) : field.type === "select" ? (
                      <Select
                        required={field.required}
                        value={String(form[field.key] ?? "")}
                        onChange={(event) => setField(field.key, event.target.value)}
                      >
                        {field.options?.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        required={field.required}
                        name={field.key}
                        {...(field.type === "email" ? { maxLength: 190 } : {})}
                        type={field.type === "datetime" ? "datetime-local" : (field.type ?? "text")}
                        value={String(form[field.key] ?? "")}
                        onChange={(event) =>
                          field.key === "map_url"
                            ? setMapUrl(event.target.value)
                            : setField(field.key, event.target.value)
                        }
                      />
                    )}
                  </>
                )}
              </label>
            ))}
          </div>
          {section === "contact" && (
            <p className="mt-3 rounded-lg bg-brand-soft px-3 py-2 text-xs leading-5 text-brand-primary">
              <i className="fa-solid fa-location-dot mr-2" />
              วาง Google Maps URL หรือโค้ด Embed แล้วระบบจะเติม Latitude และ Longitude อัตโนมัติ สำหรับลิงก์ย่อ
              maps.app.goo.gl ระบบจะดึงพิกัดเมื่อกดบันทึก
            </p>
          )}
          {section === "house-types" && (
            <div className="mt-5 grid gap-6">
              <div className="w-full">
                <p className="text-sm font-semibold text-slate-700">ภาพแบบบ้าน</p>
                <FileDropzone
                  imageSizeHint="1600 × 900 พิกเซล (16:9)"
                  title="ลากและวางภาพแบบบ้านที่นี่"
                  hint="JPG, PNG, WEBP · ไม่เกิน 5 MB"
                  accept="image/jpeg,image/png,image/webp"
                  fileName={houseTypeImage?.name}
                  file={houseTypeImage}
                  onFilesChange={(files) => setHouseTypeImage(files[0] ?? null)}
                  className="mt-2 min-h-28 overflow-hidden"
                  preview={
                    existingHouseTypeImage && !houseTypeImage ? (
                      <img
                        src={existingHouseTypeImage}
                        alt="ภาพแบบบ้านปัจจุบัน"
                        className="mb-3 h-24 max-w-full rounded-lg object-contain"
                      />
                    ) : undefined
                  }
                />
              </div>
              <HouseFloorplanEditor
                media={existingHouseTypeFloorplans}
                files={houseTypeFloorplans}
                descriptions={floorplanDescriptions}
                pendingDescriptions={pendingFloorplanDescriptions}
                disabled={busy}
                onFilesChange={updateHouseFloorplanFiles}
                onDescriptionChange={(id, value) =>
                  setFloorplanDescriptions((current) => ({ ...current, [id]: value }))
                }
                onPendingDescriptionChange={(key, value) =>
                  setPendingFloorplanDescriptions((current) => ({ ...current, [key]: value }))
                }
                onRemove={removeHouseFloorplan}
              />
            </div>
          )}
          <AdminFeedback notice={message} />
          <div className="mt-5 flex gap-3">
            <button disabled={busy} className="admin-button-primary">
              <i className="fa-solid fa-floppy-disk mr-2" />
              {busy ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(empty(fields));
                  setHouseTypeImage(null);
                  setExistingHouseTypeImage(null);
                  setHouseTypeFloorplans([]);
                  setExistingHouseTypeFloorplans([]);
                  setFloorplanDescriptions({});
                  setPendingFloorplanDescriptions({});
                }}
                className="text-sm font-semibold text-slate-500"
              >
                ยกเลิก
              </button>
            )}
          </div>
        </form>
        {!settingMode && (
          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="border-b border-slate-100 pb-3 text-base font-bold text-slate-800">รายการของโครงการ</h2>
            <div className="mt-3 space-y-2">
              {rows.map((row) => (
                <button
                  type="button"
                  key={String(row.id)}
                  onClick={() => void edit(row)}
                  className="w-full rounded-xl border border-slate-100 p-3 text-left hover:border-brand-primary/20 hover:bg-brand-soft"
                >
                  <p className="font-bold text-slate-700">
                    {String(row.name ?? row.title ?? row.phone ?? "รายการข้อมูล")}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{String(row.status ?? row.category ?? "กดเพื่อแก้ไข")}</p>
                </button>
              ))}
              {!rows.length && <p className="py-8 text-center text-sm text-slate-400">ยังไม่มีข้อมูล</p>}
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
