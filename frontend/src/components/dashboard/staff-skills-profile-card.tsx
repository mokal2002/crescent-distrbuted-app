"use client";

import { useEffect, useState } from "react";
import { Award, CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/lib/format";
import { toast } from "sonner";

interface SkillItem {
  id: string;
  name: string;
  slug: string;
  category: string | null;
}

interface StaffProfileData {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  bio: string | null;
  staffType: "REGULAR" | "FREELANCER";
  isActive: boolean;
  provider: { id: string; name: string; businessName: string | null; city: string | null };
  approvedSkills: SkillItem[];
}

interface SkillRequestHistoryItem {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  notes: string | null;
  reviewNotes: string | null;
  createdAt: string;
  reviewedAt: string | null;
  addSkills: SkillItem[];
  removeSkills: SkillItem[];
}

export function StaffSkillsProfileCard() {
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState<StaffProfileData | null>(null);
  const [allSkills, setAllSkills] = useState<SkillItem[]>([]);
  const [requests, setRequests] = useState<SkillRequestHistoryItem[]>([]);
  const [addSkillIds, setAddSkillIds] = useState<string[]>([]);
  const [removeSkillIds, setRemoveSkillIds] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const [meRes, skillsRes] = await Promise.all([
        fetch("/api/staff/me"),
        fetch("/api/skills"),
      ]);
      if (meRes.ok) {
        const d = await meRes.json();
        setMember(d.member || null);
        setRequests(d.skillRequests || []);
      }
      if (skillsRes.ok) {
        const s = await skillsRes.json();
        setAllSkills(s.skills || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (addSkillIds.length === 0 && removeSkillIds.length === 0) {
      toast.error("Select at least one skill to add or remove.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/staff/me/skill-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addSkillIds, removeSkillIds, notes: notes.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not submit skill request");
        return;
      }
      toast.success("Skill change request submitted for provider approval.");
      setAddSkillIds([]);
      setRemoveSkillIds([]);
      setNotes("");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading staff classification &amp; skills...
        </CardContent>
      </Card>
    );
  }

  if (!member) return null;

  const approvedSet = new Set(member.approvedSkills.map((s) => s.id));
  const availableToAdd = allSkills.filter((s) => !approvedSet.has(s.id));

  return (
    <Card className="rounded-2xl border-border/80">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Award className="h-5 w-5 text-primary" />
              Staff Classification &amp; Skills
            </CardTitle>
            <CardDescription>
              Provider: {member.provider.businessName || member.provider.name}
              {member.role ? ` • ${member.role}` : ""}
            </CardDescription>
          </div>
          <Badge
            className={
              member.staffType === "FREELANCER"
                ? "bg-purple-600 text-white"
                : "bg-blue-600 text-white"
            }
          >
            {member.staffType}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Approved Skills */}
        <div className="space-y-2">
          <p className="text-sm font-semibold">Approved Skills</p>
          {member.approvedSkills.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No approved skills assigned yet. Request skills below for provider approval.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {member.approvedSkills.map((s) => (
                <Badge key={s.id} variant="secondary" className="gap-1 text-xs">
                  <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                  {s.name}
                </Badge>
              ))}
            </div>
          )}
        </div>

        {/* Submit Skill Change Request */}
        <form onSubmit={handleSubmitRequest} className="space-y-4 rounded-xl border p-4 bg-muted/20">
          <div>
            <p className="text-sm font-semibold">Request Skill Changes</p>
            <p className="text-xs text-muted-foreground">
              Submitted changes remain pending until approved by your provider.
            </p>
          </div>

          {availableToAdd.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Request Additional Skills</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded-lg border bg-background p-2.5">
                {availableToAdd.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addSkillIds.includes(s.id)}
                      onChange={(e) =>
                        setAddSkillIds((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                        )
                      }
                    />
                    <span>{s.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {member.approvedSkills.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Request Skill Removal</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border bg-background p-2.5">
                {member.approvedSkills.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeSkillIds.includes(s.id)}
                      onChange={(e) =>
                        setRemoveSkillIds((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                        )
                      }
                    />
                    <span>{s.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="staff-skill-notes" className="text-xs">Notes for Provider (optional)</Label>
            <Textarea
              id="staff-skill-notes"
              rows={2}
              placeholder="Certifications or experience details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <Button type="submit" size="sm" disabled={submitting}>
            {submitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            Submit Skill Request
          </Button>
        </form>

        {/* Skill Request History */}
        <div className="space-y-2">
          <p className="text-sm font-semibold">Skill Request History</p>
          {requests.length === 0 ? (
            <p className="text-xs text-muted-foreground">No skill change requests submitted yet.</p>
          ) : (
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.id} className="rounded-lg border p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        r.status === "APPROVED"
                          ? "default"
                          : r.status === "REJECTED"
                            ? "destructive"
                            : "secondary"
                      }
                      className="gap-1 text-[10px]"
                    >
                      {r.status === "PENDING" && <Clock className="h-2.5 w-2.5" />}
                      {r.status === "APPROVED" && <CheckCircle2 className="h-2.5 w-2.5" />}
                      {r.status === "REJECTED" && <XCircle className="h-2.5 w-2.5" />}
                      {r.status}
                    </Badge>
                    <span className="text-muted-foreground">{formatDate(r.createdAt)}</span>
                  </div>
                  {r.addSkills.length > 0 && (
                    <p>
                      <strong>Add:</strong> {r.addSkills.map((s) => s.name).join(", ")}
                    </p>
                  )}
                  {r.removeSkills.length > 0 && (
                    <p>
                      <strong>Remove:</strong> {r.removeSkills.map((s) => s.name).join(", ")}
                    </p>
                  )}
                  {r.reviewNotes && (
                    <p className="text-muted-foreground">
                      <strong>Provider note:</strong> {r.reviewNotes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
