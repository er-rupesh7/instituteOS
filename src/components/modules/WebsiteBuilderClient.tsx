"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Rocket,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  WEBSITE_SECTION_TYPES,
  addWebsiteSection,
  removeWebsiteSection,
  reorderWebsiteSections,
  toggleWebsiteSectionVisibility,
  updateWebsiteSection,
  type WebsiteSection,
  type WebsiteSectionType,
} from "@/lib/website/sections";

export interface CmsCourseRow {
  id: string;
  title: string;
  target_exam: string;
  eligibility: string;
  batch_schedule: string;
  fee_summary: string;
  is_published: boolean;
}

export interface CmsFacultyRow {
  id: string;
  full_name: string;
  designation: string;
  subject_specialty: string;
  qualification: string;
  experience_years: number;
  photo_url: string | null;
  is_published: boolean;
}

export interface CmsTopperRow {
  id: string;
  student_name: string;
  exam_name: string;
  rank_or_score: string;
  achievement_year: number;
  publication_consent_granted: boolean;
  is_published: boolean;
}

export interface CmsAnnouncementRow {
  id: string;
  title: string;
  summary: string;
  category: "admission" | "scholarship" | "upcoming_test" | "general";
  is_published: boolean;
}

export function WebsiteBuilderClient({
  supabaseReady,
  initialSections,
  latestPublishedVersion,
  initialCourses,
  initialFaculty,
  initialToppers,
  initialAnnouncements,
}: {
  supabaseReady: boolean;
  initialSections: WebsiteSection[];
  latestPublishedVersion: number | null;
  initialCourses: CmsCourseRow[];
  initialFaculty: CmsFacultyRow[];
  initialToppers: CmsTopperRow[];
  initialAnnouncements: CmsAnnouncementRow[];
}) {
  const [subTab, setSubTab] = useState<
    "sections" | "courses" | "faculty" | "toppers" | "announcements" | "preview"
  >("sections");
  const [sections, setSections] = useState<WebsiteSection[]>(initialSections);
  const [selectedId, setSelectedId] = useState<string>(
    initialSections[0]?.id ?? "",
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [newSectionType, setNewSectionType] =
    useState<WebsiteSectionType>("text_image");
  const [publishedVersion, setPublishedVersion] = useState<number | null>(
    latestPublishedVersion,
  );
  const [saving, setSaving] = useState(false);
  const [itemBusy, setItemBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  // Structured items state
  const [courses, setCourses] = useState<CmsCourseRow[]>(initialCourses);
  const [faculty, setFaculty] = useState<CmsFacultyRow[]>(initialFaculty);
  const [toppers, setToppers] = useState<CmsTopperRow[]>(initialToppers);
  const [announcements, setAnnouncements] =
    useState<CmsAnnouncementRow[]>(initialAnnouncements);

  // Course form
  const [courseTitle, setCourseTitle] = useState("");
  const [courseExam, setCourseExam] = useState("");
  const [courseSchedule, setCourseSchedule] = useState("");

  // Faculty form
  const [facName, setFacName] = useState("");
  const [facSubject, setFacSubject] = useState("");
  const [facQual, setFacQual] = useState("");
  const [facPhoto, setFacPhoto] = useState("");

  // Topper form
  const [topName, setTopName] = useState("");
  const [topExam, setTopExam] = useState("");
  const [topRank, setTopRank] = useState("");
  const [topConsent, setTopConsent] = useState(false);
  const [topPublish, setTopPublish] = useState(false);

  // Announcement form
  const [annTitle, setAnnTitle] = useState("");
  const [annSummary, setAnnSummary] = useState("");
  const [annCat, setAnnCat] = useState<
    "admission" | "scholarship" | "upcoming_test" | "general"
  >("admission");

  const selectedSection = sections.find((s) => s.id === selectedId) ?? sections[0];

  async function persistSections(action: "save_draft" | "publish") {
    setNotice(null);
    if (!supabaseReady) {
      setNotice({
        type: "err",
        text: "Supabase credentials are not configured yet. Connect .env.local to save and publish dynamic homepage versions.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/v1/website/pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "home",
          title: "Institute Homepage",
          action,
          sections,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { version?: { version_number: number } };
        error?: { message: string };
      };
      if (!res.ok || !json.success) {
        setNotice({
          type: "err",
          text: json.error?.message ?? "Failed to save homepage",
        });
        return;
      }

      if (action === "publish" && json.data?.version?.version_number) {
        setPublishedVersion(json.data.version.version_number);
      }
      setNotice({
        type: "ok",
        text:
          action === "publish"
            ? `Published version v${json.data?.version?.version_number ?? ""} live on institute homepage!`
            : `Saved draft version v${json.data?.version?.version_number ?? ""}.`,
      });
    } finally {
      setSaving(false);
    }
  }

  async function uploadSectionImage(
    category: "hero" | "faculty" | "topper" | "gallery",
    file: File,
    onDone: (publicUrl: string) => void,
  ) {
    if (!supabaseReady) {
      setNotice({
        type: "err",
        text: "Connect Supabase in .env.local to upload images to storage.",
      });
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "webp";
    const safeExt = ["png", "jpg", "jpeg", "webp", "svg"].includes(ext)
      ? ext
      : "webp";

    const res = await fetch("/api/v1/website/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, fileExt: safeExt }),
    });
    const json = (await res.json()) as {
      success: boolean;
      data?: { uploadUrl: string; publicUrl: string };
      error?: { message: string };
    };
    if (!res.ok || !json.success || !json.data) {
      setNotice({
        type: "err",
        text: json.error?.message ?? "Image upload failed",
      });
      return;
    }

    const up = await fetch(json.data.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type || "image/webp" },
      body: file,
    });
    if (up.ok) {
      onDone(json.data.publicUrl);
      setNotice({ type: "ok", text: "Image uploaded." });
    }
  }

  async function deleteCmsItem(
    kind: "course" | "faculty" | "topper" | "announcement",
    id: string,
  ) {
    setNotice(null);
    setItemBusy(`delete:${kind}:${id}`);
    try {
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, operation: "delete", id }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.success) {
        setNotice({ type: "err", text: json.error?.message ?? "Failed to remove item" });
        return;
      }
      if (kind === "course") setCourses((prev) => prev.filter((item) => item.id !== id));
      if (kind === "faculty") setFaculty((prev) => prev.filter((item) => item.id !== id));
      if (kind === "topper") setToppers((prev) => prev.filter((item) => item.id !== id));
      if (kind === "announcement") {
        setAnnouncements((prev) => prev.filter((item) => item.id !== id));
      }
      setNotice({ type: "ok", text: "Item deleted from website CMS." });
    } finally {
      setItemBusy(null);
    }
  }

  async function togglePublishCourse(course: CmsCourseRow) {
    setNotice(null);
    setItemBusy(`toggle:course:${course.id}`);
    try {
      const nextState = !course.is_published;
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "course",
          data: {
            id: course.id,
            title: course.title,
            targetExam: course.target_exam,
            eligibility: course.eligibility,
            batchSchedule: course.batch_schedule,
            feeSummary: course.fee_summary,
            isPublished: nextState,
          },
        }),
      });
      const json = (await res.json()) as { success: boolean; error?: { message: string } };
      if (!res.ok || !json.success) {
        setNotice({ type: "err", text: json.error?.message ?? "Failed to update course visibility" });
        return;
      }
      setCourses((prev) =>
        prev.map((item) => (item.id === course.id ? { ...item, is_published: nextState } : item)),
      );
      setNotice({ type: "ok", text: nextState ? "Course published." : "Course unpublished." });
    } finally {
      setItemBusy(null);
    }
  }

  async function togglePublishFaculty(member: CmsFacultyRow) {
    setNotice(null);
    setItemBusy(`toggle:faculty:${member.id}`);
    try {
      const nextState = !member.is_published;
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "faculty",
          data: {
            id: member.id,
            fullName: member.full_name,
            designation: member.designation,
            subjectSpecialty: member.subject_specialty,
            qualification: member.qualification,
            experienceYears: member.experience_years,
            photoUrl: member.photo_url ?? "",
            isPublished: nextState,
          },
        }),
      });
      const json = (await res.json()) as { success: boolean; error?: { message: string } };
      if (!res.ok || !json.success) {
        setNotice({ type: "err", text: json.error?.message ?? "Failed to update faculty visibility" });
        return;
      }
      setFaculty((prev) =>
        prev.map((item) => (item.id === member.id ? { ...item, is_published: nextState } : item)),
      );
      setNotice({ type: "ok", text: nextState ? "Faculty published." : "Faculty unpublished." });
    } finally {
      setItemBusy(null);
    }
  }

  async function togglePublishTopper(topper: CmsTopperRow) {
    setNotice(null);
    setItemBusy(`toggle:topper:${topper.id}`);
    try {
      const nextState = !topper.is_published;
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "topper",
          data: {
            id: topper.id,
            studentName: topper.student_name,
            examName: topper.exam_name,
            rankOrScore: topper.rank_or_score,
            achievementYear: topper.achievement_year,
            publicationConsentGranted: topper.publication_consent_granted,
            isPublished: nextState,
          },
        }),
      });
      const json = (await res.json()) as { success: boolean; error?: { message: string } };
      if (!res.ok || !json.success) {
        setNotice({ type: "err", text: json.error?.message ?? "Failed to update achievement visibility" });
        return;
      }
      setToppers((prev) =>
        prev.map((item) => (item.id === topper.id ? { ...item, is_published: nextState } : item)),
      );
      setNotice({ type: "ok", text: nextState ? "Achievement published." : "Achievement unpublished." });
    } finally {
      setItemBusy(null);
    }
  }

  async function togglePublishAnnouncement(announcement: CmsAnnouncementRow) {
    setNotice(null);
    setItemBusy(`toggle:announcement:${announcement.id}`);
    try {
      const nextState = !announcement.is_published;
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "announcement",
          data: {
            id: announcement.id,
            title: announcement.title,
            summary: announcement.summary,
            category: announcement.category,
            isPublished: nextState,
          },
        }),
      });
      const json = (await res.json()) as { success: boolean; error?: { message: string } };
      if (!res.ok || !json.success) {
        setNotice({ type: "err", text: json.error?.message ?? "Failed to update announcement visibility" });
        return;
      }
      setAnnouncements((prev) =>
        prev.map((item) =>
          item.id === announcement.id ? { ...item, is_published: nextState } : item,
        ),
      );
      setNotice({ type: "ok", text: nextState ? "Announcement published." : "Announcement unpublished." });
    } finally {
      setItemBusy(null);
    }
  }

  async function addCourse(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setItemBusy("add:course");
    try {
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "course",
          data: {
            title: courseTitle,
            targetExam: courseExam,
            batchSchedule: courseSchedule,
            isPublished: true,
          },
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { item: CmsCourseRow };
        error?: { message: string };
      };
      if (res.ok && json.success && json.data) {
        setCourses((prev) => [...prev, json.data!.item]);
        setCourseTitle("");
        setCourseExam("");
        setCourseSchedule("");
        setNotice({ type: "ok", text: "Course published." });
      } else {
        setNotice({ type: "err", text: json.error?.message ?? "Failed to save course" });
      }
    } finally {
      setItemBusy(null);
    }
  }

  async function addFaculty(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setItemBusy("add:faculty");
    try {
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "faculty",
          data: {
            fullName: facName,
            subjectSpecialty: facSubject,
            qualification: facQual,
            photoUrl: facPhoto,
            isPublished: true,
          },
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { item: CmsFacultyRow };
        error?: { message: string };
      };
      if (res.ok && json.success && json.data) {
        setFaculty((prev) => [...prev, json.data!.item]);
        setFacName("");
        setFacSubject("");
        setFacQual("");
        setFacPhoto("");
        setNotice({ type: "ok", text: "Faculty card published." });
      } else {
        setNotice({ type: "err", text: json.error?.message ?? "Failed to save faculty" });
      }
    } finally {
      setItemBusy(null);
    }
  }

  async function addTopper(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setItemBusy("add:topper");
    try {
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "topper",
          data: {
            studentName: topName,
            examName: topExam,
            rankOrScore: topRank,
            publicationConsentGranted: topConsent,
            isPublished: topPublish,
          },
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { item: CmsTopperRow };
        error?: { message: string };
      };
      if (res.ok && json.success && json.data) {
        setToppers((prev) => [...prev, json.data!.item]);
        setTopName("");
        setTopExam("");
        setTopRank("");
        setTopConsent(false);
        setTopPublish(false);
        setNotice({ type: "ok", text: "Achievement record saved." });
      } else {
        setNotice({
          type: "err",
          text: json.error?.message ?? "Failed to save achievement",
        });
      }
    } finally {
      setItemBusy(null);
    }
  }

  async function addAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setItemBusy("add:announcement");
    try {
      const res = await fetch("/api/v1/website/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "announcement",
          data: {
            title: annTitle,
            summary: annSummary,
            category: annCat,
            isPublished: true,
          },
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { item: CmsAnnouncementRow };
        error?: { message: string };
      };
      if (res.ok && json.success && json.data) {
        setAnnouncements((prev) => [json.data!.item, ...prev]);
        setAnnTitle("");
        setAnnSummary("");
        setNotice({ type: "ok", text: "Announcement published." });
      } else {
        setNotice({
          type: "err",
          text: json.error?.message ?? "Failed to save announcement",
        });
      }
    } finally {
      setItemBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["sections", "Page Sections & Order"],
              ["courses", `Courses (${courses.length})`],
              ["faculty", `Faculty (${faculty.length})`],
              ["toppers", `Toppers (${toppers.length})`],
              ["announcements", `Announcements (${announcements.length})`],
              ["preview", "Live Preview"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={subTab === id ? "default" : "outline"}
              onClick={() => setSubTab(id)}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {publishedVersion ? (
            <Badge variant="success">Live v{publishedVersion}</Badge>
          ) : (
            <Badge variant="neutral">Not Yet Published</Badge>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={saving}
            onClick={() => void persistSections("save_draft")}
          >
            <Save className="h-4 w-4" /> Save Draft
          </Button>
          <Button
            size="sm"
            disabled={saving}
            onClick={() => void persistSections("publish")}
          >
            <Rocket className="h-4 w-4" /> Publish Live
          </Button>
        </div>
      </div>

      {notice ? (
        <div
          className={`rounded-lg border p-3 text-xs ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      {subTab === "sections" ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">Homepage Sections</CardTitle>
              <CardDescription>
                Drag and drop rows (or use arrows) to reorder, toggle visibility, or add a new section.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <select
                  className="flex min-h-10 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  value={newSectionType}
                  onChange={(e) =>
                    setNewSectionType(e.target.value as WebsiteSectionType)
                  }
                >
                  {WEBSITE_SECTION_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st.replace("_", " ")}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  onClick={() => {
                    const updated = addWebsiteSection(sections, newSectionType);
                    setSections(updated);
                    setSelectedId(updated[updated.length - 1]?.id ?? "");
                  }}
                >
                  <Plus className="h-4 w-4" /> Add
                </Button>
              </div>

              <div className="space-y-2">
                {sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== idx) {
                        setSections((prev) =>
                          reorderWebsiteSections(prev, dragIndex, idx),
                        );
                      }
                      setDragIndex(null);
                    }}
                    onClick={() => setSelectedId(sec.id)}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                      selectedId === sec.id
                        ? "border-blue-600 bg-blue-50"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <GripVertical className="h-4 w-4 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {sec.title}
                        </p>
                        <p className="text-[11px] text-slate-500">{sec.type}</p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label="Move up"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSections((prev) =>
                            reorderWebsiteSections(prev, idx, idx - 1),
                          );
                        }}
                        className="rounded p-1 hover:bg-slate-200"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move down"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSections((prev) =>
                            reorderWebsiteSections(prev, idx, idx + 1),
                          );
                        }}
                        className="rounded p-1 hover:bg-slate-200"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={sec.visible ? "Hide section" : "Show section"}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSections((prev) =>
                            toggleWebsiteSectionVisibility(
                              prev,
                              sec.id,
                              !sec.visible,
                            ),
                          );
                        }}
                        className="rounded p-1 hover:bg-slate-200"
                      >
                        {sec.visible ? (
                          <Eye className="h-3.5 w-3.5 text-emerald-700" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label="Delete section"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSections((prev) =>
                            removeWebsiteSection(prev, sec.id),
                          );
                        }}
                        className="rounded p-1 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">
                Edit Selected Section ({selectedSection?.type ?? "none"})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {selectedSection ? (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Heading</label>
                    <Input
                      value={selectedSection.title}
                      onChange={(e) =>
                        setSections((prev) =>
                          updateWebsiteSection(prev, selectedSection.id, {
                            title: e.target.value,
                          }),
                        )
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Subtitle</label>
                    <Input
                      value={selectedSection.subtitle}
                      onChange={(e) =>
                        setSections((prev) =>
                          updateWebsiteSection(prev, selectedSection.id, {
                            subtitle: e.target.value,
                          }),
                        )
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Body Copy</label>
                    <textarea
                      rows={3}
                      className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
                      value={selectedSection.body}
                      onChange={(e) =>
                        setSections((prev) =>
                          updateWebsiteSection(prev, selectedSection.id, {
                            body: e.target.value,
                          }),
                        )
                      }
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium">CTA Label</label>
                      <Input
                        value={selectedSection.ctaLabel}
                        onChange={(e) =>
                          setSections((prev) =>
                            updateWebsiteSection(prev, selectedSection.id, {
                              ctaLabel: e.target.value,
                            }),
                          )
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">CTA Link</label>
                      <Input
                        value={selectedSection.ctaHref}
                        onChange={(e) =>
                          setSections((prev) =>
                            updateWebsiteSection(prev, selectedSection.id, {
                              ctaHref: e.target.value,
                            }),
                          )
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Section Image URL (or upload)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        value={selectedSection.imageUrl}
                        onChange={(e) =>
                          setSections((prev) =>
                            updateWebsiteSection(prev, selectedSection.id, {
                              imageUrl: e.target.value,
                            }),
                          )
                        }
                      />
                      <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium hover:bg-slate-50">
                        <Upload className="h-4 w-4" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              void uploadSectionImage("hero", f, (url) => {
                                setSections((prev) =>
                                  updateWebsiteSection(prev, selectedSection.id, {
                                    imageUrl: url,
                                  }),
                                );
                              });
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Select a section to edit.</p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {subTab === "courses" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Course / Batch Card</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={addCourse} className="space-y-3">
                <Input
                  placeholder="Course Title (e.g. Arjuna JEE)"
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                />
                <Input
                  placeholder="Target Exam (e.g. JEE Main & Advanced)"
                  value={courseExam}
                  onChange={(e) => setCourseExam(e.target.value)}
                />
                <Input
                  placeholder="Batch Schedule"
                  value={courseSchedule}
                  onChange={(e) => setCourseSchedule(e.target.value)}
                />
                <Button type="submit" disabled={itemBusy === "add:course"}>
                  {itemBusy === "add:course" ? "Saving..." : "Publish Course"}
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Published Courses</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {courses.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-4 text-slate-500">
                  No courses created yet. Add one on the left.
                </p>
              ) : null}
              {courses.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start justify-between gap-2 rounded border border-slate-200 p-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{c.title}</p>
                      <Badge variant={c.is_published ? "success" : "neutral"}>
                        {c.is_published ? "Published" : "Hidden"}
                      </Badge>
                    </div>
                    <p className="text-slate-500">{c.target_exam}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={itemBusy !== null}
                      onClick={() => void togglePublishCourse(c)}
                      title={c.is_published ? "Unpublish" : "Publish"}
                      aria-label={c.is_published ? "Unpublish course" : "Publish course"}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {c.is_published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      disabled={itemBusy !== null}
                      onClick={() => void deleteCmsItem("course", c.id)}
                      title="Delete course"
                      aria-label="Delete course"
                      className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {subTab === "faculty" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Faculty Member</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={addFaculty} className="space-y-3">
                <Input
                  placeholder="Full Name"
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                />
                <Input
                  placeholder="Subject Specialty (e.g. Physics)"
                  value={facSubject}
                  onChange={(e) => setFacSubject(e.target.value)}
                />
                <Input
                  placeholder="Qualification (e.g. M.Tech IIT)"
                  value={facQual}
                  onChange={(e) => setFacQual(e.target.value)}
                />
                <Input
                  placeholder="Photo URL (optional)"
                  value={facPhoto}
                  onChange={(e) => setFacPhoto(e.target.value)}
                />
                <Button type="submit" disabled={itemBusy === "add:faculty"}>
                  {itemBusy === "add:faculty" ? "Saving..." : "Publish Faculty Card"}
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Faculty Directory</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {faculty.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-4 text-slate-500">
                  No faculty cards added yet.
                </p>
              ) : null}
              {faculty.map((f) => (
                <div
                  key={f.id}
                  className="flex items-start justify-between gap-2 rounded border border-slate-200 p-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{f.full_name}</p>
                      <Badge variant={f.is_published ? "success" : "neutral"}>
                        {f.is_published ? "Published" : "Hidden"}
                      </Badge>
                    </div>
                    <p className="text-slate-500">
                      {f.subject_specialty} • {f.qualification}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={itemBusy !== null}
                      onClick={() => void togglePublishFaculty(f)}
                      title={f.is_published ? "Unpublish" : "Publish"}
                      aria-label={f.is_published ? "Unpublish faculty" : "Publish faculty"}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {f.is_published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      disabled={itemBusy !== null}
                      onClick={() => void deleteCmsItem("faculty", f.id)}
                      title="Delete faculty"
                      aria-label="Delete faculty"
                      className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {subTab === "toppers" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Topper / Achievement</CardTitle>
              <CardDescription>
                Student/guardian publication consent is required before publishing names, photos, or ranks.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={addTopper} className="space-y-3">
                <Input
                  placeholder="Student Name"
                  value={topName}
                  onChange={(e) => setTopName(e.target.value)}
                />
                <Input
                  placeholder="Exam (e.g. NEET UG 2026)"
                  value={topExam}
                  onChange={(e) => setTopExam(e.target.value)}
                />
                <Input
                  placeholder="Rank / Score (e.g. 695/720)"
                  value={topRank}
                  onChange={(e) => setTopRank(e.target.value)}
                />
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={topConsent}
                    onChange={(e) => setTopConsent(e.target.checked)}
                  />
                  <span>Student &amp; guardian publication consent obtained</span>
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={topPublish}
                    onChange={(e) => setTopPublish(e.target.checked)}
                  />
                  <span>Publish immediately on homepage</span>
                </label>
                <Button type="submit" disabled={itemBusy === "add:topper"}>
                  {itemBusy === "add:topper" ? "Saving..." : "Save Achievement"}
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Achievements List</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {toppers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-4 text-slate-500">
                  No achievements added yet.
                </p>
              ) : null}
              {toppers.map((t) => (
                <div
                  key={t.id}
                  className="flex items-start justify-between gap-2 rounded border border-slate-200 p-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">
                        {t.student_name} — {t.rank_or_score}
                      </p>
                      <Badge variant={t.is_published ? "success" : "neutral"}>
                        {t.is_published ? "Published" : "Draft"}
                      </Badge>
                    </div>
                    <p className="text-slate-500">
                      {t.exam_name} • Consent:{" "}
                      {t.publication_consent_granted ? "Verified" : "Pending"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={itemBusy !== null}
                      onClick={() => void togglePublishTopper(t)}
                      title={t.is_published ? "Unpublish" : "Publish"}
                      aria-label={t.is_published ? "Unpublish topper" : "Publish topper"}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {t.is_published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      disabled={itemBusy !== null}
                      onClick={() => void deleteCmsItem("topper", t.id)}
                      title="Delete topper"
                      aria-label="Delete topper"
                      className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {subTab === "announcements" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Add Admission / Scholarship / Test Announcement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={addAnnouncement} className="space-y-3">
                <Input
                  placeholder="Announcement Title"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                />
                <select
                  className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  value={annCat}
                  onChange={(e) =>
                    setAnnCat(
                      e.target.value as
                        | "admission"
                        | "scholarship"
                        | "upcoming_test"
                        | "general",
                    )
                  }
                >
                  <option value="admission">Admission Announcement</option>
                  <option value="scholarship">Scholarship Announcement</option>
                  <option value="upcoming_test">Upcoming Test</option>
                  <option value="general">General Notice</option>
                </select>
                <textarea
                  rows={3}
                  placeholder="Summary details..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
                  value={annSummary}
                  onChange={(e) => setAnnSummary(e.target.value)}
                />
                <Button type="submit" disabled={itemBusy === "add:announcement"}>
                  {itemBusy === "add:announcement" ? "Publishing..." : "Publish Announcement"}
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Active Notices</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {announcements.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-4 text-slate-500">
                  No notices published yet.
                </p>
              ) : null}
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-2 rounded border border-slate-200 p-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{a.title}</p>
                      <Badge variant={a.is_published ? "success" : "neutral"}>
                        {a.is_published ? "Published" : "Hidden"}
                      </Badge>
                    </div>
                    <p className="text-slate-500">{a.category}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={itemBusy !== null}
                      onClick={() => void togglePublishAnnouncement(a)}
                      title={a.is_published ? "Unpublish" : "Publish"}
                      aria-label={
                        a.is_published ? "Unpublish announcement" : "Publish announcement"
                      }
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {a.is_published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      disabled={itemBusy !== null}
                      onClick={() => void deleteCmsItem("announcement", a.id)}
                      title="Delete announcement"
                      aria-label="Delete announcement"
                      className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {subTab === "preview" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Draft Layout Preview</CardTitle>
            <CardDescription>
              Showing visible sections in current order plus published content summary before publishing.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <span>Published Courses: {courses.filter((c) => c.is_published).length}</span>
              <span>•</span>
              <span>Published Faculty: {faculty.filter((f) => f.is_published).length}</span>
              <span>•</span>
              <span>Published Toppers: {toppers.filter((t) => t.is_published).length}</span>
              <span>•</span>
              <span>
                Active Notices: {announcements.filter((a) => a.is_published).length}
              </span>
            </div>
            {sections
              .filter((s) => s.visible)
              .map((s) => (
                <div
                  key={s.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <Badge className="mb-1.5">{s.type}</Badge>
                  <p className="text-base font-bold text-slate-900">{s.title}</p>
                  {s.subtitle ? (
                    <p className="mt-0.5 text-xs font-medium text-slate-600">{s.subtitle}</p>
                  ) : null}
                  {s.body ? (
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{s.body}</p>
                  ) : null}
                  {s.ctaLabel ? (
                    <span className="mt-3 inline-flex rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                      CTA: {s.ctaLabel} ({s.ctaHref || "#"})
                    </span>
                  ) : null}
                </div>
              ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
