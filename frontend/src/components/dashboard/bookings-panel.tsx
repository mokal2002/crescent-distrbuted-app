"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, CreditCard, Check, X, Star, Clock, RotateCcw, Phone, MessageSquare, CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyStateCard } from "@/components/cards/empty-state-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { formatCurrency, formatDate } from "@/lib/format";
import { openRazorpayCheckout, type RazorpayClientPayload } from "@/lib/payments/razorpay-client";
import { toast } from "sonner";

interface BookingItem {
  id: string;
  bookingNumber: string;
  status: string;
  paymentStatus: string;
  deliveryType?: "REMOTE" | "ONSITE";
  startDate: string;
  timeSlot: string | null;
  totalPrice: string | number;
  providerEarnings: string | number;
  service: {
    id: string;
    title: string;
    slug: string;
    requiredSkills?: { skill: { id: string; name: string } }[];
  };
  customer: { id: string; name: string; email: string; phone?: string | null };
  provider: { id: string; name: string; businessName: string | null };
  staff?: { id: string; name: string; role?: string | null; staffType?: "REGULAR" | "FREELANCER" } | null;
  staffAssignmentStatus?: string;
  staffRejectionReason?: string | null;
  serviceAddress?: string | null;
  servicePinCode?: string | null;
  notes?: string | null;
  issueDescription?: string | null;
  confirmationMethod?: "PHONE" | "WHATSAPP" | "IN_APP_CHAT" | null;
  confirmedAt?: string | null;
  confirmedById?: string | null;
  autoOfferStatus?: string | null;
  autoOfferScheduledAt?: string | null;
  staffOffers?: {
    id: string;
    staffMemberId: string;
    attempt: number;
    status: "PENDING" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "WITHDRAWN";
    expiresAt: string;
    respondedAt?: string | null;
    rejectionReason?: string | null;
    staffMember: { id: string; name: string; staffType: string };
  }[];
  statusHistory?: { status?: string; staffAssignmentStatus?: string; confirmationMethod?: string; actorRole?: string; note?: string; at?: string }[];
  review?: { id: string; rating: number } | null;
}

interface StaffAutoOfferItem {
  id: string;
  bookingId: string;
  attempt: number;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "WITHDRAWN";
  expiresAt: string;
  respondedAt?: string | null;
  booking: {
    id: string;
    bookingNumber: string;
    status: string;
    deliveryType: "REMOTE" | "ONSITE";
    startDate: string;
    timeSlot: string | null;
    issueDescription?: string | null;
    servicePinCode?: string | null;
    service: { id: string; title: string; durationMinutes: number };
    provider: { id: string; name: string; businessName?: string | null };
  };
}

function buildTelHref(phone?: string | null): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return `tel:${hasPlus ? "+" : ""}${digits}`;
}

function buildWhatsAppHref(
  phone?: string | null,
  bookingNumber?: string,
  serviceTitle?: string
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const text = encodeURIComponent(
    `Hi, regarding your Crescent booking ${bookingNumber || ""} (${serviceTitle || "Service"}).`
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case "PENDING":
      return "Awaiting Provider Confirmation";
    case "PAY_TO_CONFIRM":
      return "Awaiting Payment / Confirmation";
    case "PAID":
      return "Paid • Awaiting Confirmation";
    case "CONFIRMED":
      return "Confirmed";
    case "IN_PROGRESS":
      return "In Progress";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
    case "EXPIRED":
      return "Expired";
    default:
      return status.replaceAll("_", " ");
  }
}

const RESCHEDULE_SLOTS = ["09:00 AM", "10:30 AM", "12:00 PM", "02:00 PM", "03:30 PM", "05:00 PM"];

const statusColors: Record<string, string> = {
  PENDING: "bg-warning/15 text-warning border-0",
  PAY_TO_CONFIRM: "bg-secondary text-secondary-foreground border-0",
  PAID: "bg-accent text-accent-foreground border-0",
  CONFIRMED: "bg-accent text-accent-foreground border-0",
  IN_PROGRESS: "bg-secondary text-secondary-foreground border-0",
  COMPLETED: "bg-success/15 text-success border-0",
  CANCELLED: "bg-destructive/15 text-destructive border-0",
};

export function BookingsPanel({ role }: { role: "CUSTOMER" | "PROVIDER" | "STAFF" | "ADMIN" | "SUPER_ADMIN" }) {
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewTarget, setReviewTarget] = useState<BookingItem | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [payingBookingId, setPayingBookingId] = useState<string | null>(null);
  const [staffList, setStaffList] = useState<
    {
      id: string;
      name: string;
      isActive?: boolean;
      staffType?: "REGULAR" | "FREELANCER";
      serviceIds?: string[];
      approvedSkills?: { id: string; name: string }[];
    }[]
  >([]);

  function getStaffEligibilityForBooking(
    st: (typeof staffList)[number],
    b: BookingItem
  ): { eligible: boolean; reason?: string } {
    if (st.isActive === false) {
      return { eligible: false, reason: "Inactive" };
    }
    const reqSkills = b.service.requiredSkills?.map((r) => r.skill) ?? [];
    if (reqSkills.length > 0) {
      const approvedIds = new Set((st.approvedSkills ?? []).map((s) => s.id));
      const missing = reqSkills.filter((r) => !approvedIds.has(r.id));
      if (missing.length > 0) {
        return {
          eligible: false,
          reason: `Missing skill: ${missing.map((m) => m.name).join(", ")}`,
        };
      }
    }
    if ((st.serviceIds?.length ?? 0) > 0 && !st.serviceIds!.includes(b.service.id)) {
      return { eligible: false, reason: "Not assigned to service" };
    }
    return { eligible: true };
  }
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingItem | null>(null);
  const [resDate, setResDate] = useState("");
  const [resSlot, setResSlot] = useState(RESCHEDULE_SLOTS[0]);
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [refundTarget, setRefundTarget] = useState<BookingItem | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [staffFilter, setStaffFilter] = useState<"all" | "offered" | "pending" | "active" | "completed">("all");
  const [historyTarget, setHistoryTarget] = useState<BookingItem | null>(null);
  const [confirmMethod, setConfirmMethod] = useState<"PHONE" | "WHATSAPP" | "IN_APP_CHAT">("PHONE");
  const [confirmNote, setConfirmNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);
  const [staffOffers, setStaffOffers] = useState<StaffAutoOfferItem[]>([]);
  const [respondingOfferId, setRespondingOfferId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailPayload, setDetailPayload] = useState<{
    booking?: BookingItem & {
      currency?: string;
      customer?: { id: string; name: string; email?: string | null; phone?: string | null };
      provider?: { id: string; name: string; businessName?: string | null; email?: string | null; phone?: string | null };
    };
    notifications?: { id: string; title: string; body: string; createdAt: string }[];
    accessContext?: { customerContactMasked?: boolean };
  } | null>(null);

  function openBookingDetails(b: BookingItem) {
    setHistoryTarget(b);
    setDetailPayload(null);
    setDetailLoading(true);
    fetch(`/api/bookings/${b.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setDetailPayload(d);
      })
      .finally(() => setDetailLoading(false));
  }

  async function loadBookings() {
    setLoading(true);
    try {
      const scope = role === "ADMIN" || role === "SUPER_ADMIN" ? "all" : role === "PROVIDER" ? "provider" : "mine";
      const res = await fetch(`/api/bookings?scope=${scope}`);
      const data = await res.json();
      setBookings(data.bookings || []);
    } finally {
      setLoading(false);
    }
  }

  async function loadStaffOffers() {
    if (role !== "STAFF") return;
    const res = await fetch("/api/staff/offers");
    if (res.ok) {
      const data = await res.json();
      setStaffOffers(data.offers || []);
      setNowMs(Date.now());
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      void loadBookings();
      if (role === "PROVIDER") {
        fetch("/api/staff")
          .then((r) => (r.ok ? r.json() : { staff: [] }))
          .then((d) => setStaffList(d.staff || []));
      }
      if (role === "STAFF") {
        void loadStaffOffers();
      }
    }, 0);
    return () => clearTimeout(t);
  }, [role]);

  async function respondToAutoOffer(offer: StaffAutoOfferItem, action: "ACCEPT" | "REJECT") {
    setRespondingOfferId(offer.id);
    try {
      const res = await fetch(`/api/bookings/${offer.booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staffAction: action,
          staffOfferId: offer.id,
          ...(action === "REJECT" ? { staffRejectionReason: "Unavailable for this slot" } : {}),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(d.error || "Could not respond to offer");
        void loadStaffOffers();
        return;
      }
      toast.success(action === "ACCEPT" ? "Offer accepted and job assigned to you" : "Offer declined");
      void loadStaffOffers();
      void loadBookings();
    } finally {
      setRespondingOfferId(null);
    }
  }

  async function cancelAutoOffersForBooking(bookingId: string) {
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cancelAutoOffers: true }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(d.error || "Could not cancel automatic offers");
      return;
    }
    toast.success("Automatic offers cancelled");
    setHistoryTarget(null);
    void loadBookings();
  }

  async function confirmAppointment(b: BookingItem) {
    setConfirming(true);
    try {
      const res = await fetch(`/api/bookings/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "CONFIRMED",
          confirmationMethod: confirmMethod,
          confirmationNote: confirmNote.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not confirm booking");
        return;
      }
      toast.success(`Appointment confirmed via ${confirmMethod.replaceAll("_", " ")}`);
      setConfirmNote("");
      setHistoryTarget(null);
      loadBookings();
    } finally {
      setConfirming(false);
    }
  }

  async function openInAppChat(b: BookingItem) {
    setOpeningChat(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientId: b.customer.id,
          serviceId: b.service.id,
          content: `Hi ${b.customer.name}, I am reviewing your booking ${b.bookingNumber} (${b.service.title}) for ${formatDate(b.startDate)}${b.timeSlot ? ` at ${b.timeSlot}` : ""}.`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not open chat");
        return;
      }
      const convoId = data.conversationId || data.message?.conversationId;
      setConfirmMethod("IN_APP_CHAT");
      setHistoryTarget(null);
      router.push(convoId ? `/dashboard?tab=messages&conversationId=${encodeURIComponent(convoId)}` : "/dashboard?tab=messages");
    } finally {
      setOpeningChat(false);
    }
  }

  async function updateStatus(id: string, status: string, cancellationReason?: string) {
    const res = await fetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, cancellationReason }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Update failed");
      return;
    }
    toast.success(`Booking updated to ${status}`);
    loadBookings();
  }

  async function assignStaff(bookingId: string, staffId: string) {
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success("Staff assigned");
      loadBookings();
    } else toast.error(data.error || "Failed to assign staff");
  }

  async function submitReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    const res = await fetch(`/api/bookings/${rescheduleTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: resDate, timeSlot: resSlot }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Reschedule failed");
      return;
    }
    toast.success("Booking rescheduled");
    setRescheduleTarget(null);
    loadBookings();
  }

  async function submitCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    await updateStatus(cancelTarget.id, "CANCELLED", cancelReason || "Cancelled by user");
    setCancelTarget(null);
    setCancelReason("");
  }

  async function submitRefundRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    const res = await fetch("/api/refunds/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId: refundTarget.id, reason: refundReason }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Refund request failed");
      return;
    }
    toast.success("Refund request submitted for admin review");
    setRefundTarget(null);
    setRefundReason("");
  }

  async function handlePay(booking: BookingItem) {
    if (payingBookingId) return;
    setPayingBookingId(booking.id);
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: booking.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Payment initialization failed");
        return;
      }

      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }

      if (data.clientPayload && data.transactionId) {
        const result = await openRazorpayCheckout({
          transactionId: data.transactionId,
          clientPayload: data.clientPayload as RazorpayClientPayload,
          serviceTitle: booking.service.title,
          bookingNumber: booking.bookingNumber,
          customerName: booking.customer.name,
          customerEmail: booking.customer.email,
        });

        if (result.outcome === "verified") {
          toast.success(result.message || "Payment completed! Booking confirmed.");
        } else if (result.outcome === "cancelled") {
          toast.info(result.message || "Payment cancelled.");
        } else if (result.outcome === "pending") {
          toast.info(result.message || "Payment processing. Webhook will reconcile status.");
        } else {
          toast.error(result.message || "Payment failed. Please try again.");
        }
        loadBookings();
        return;
      }

      if (data.status === "PAID") {
        toast.success("Payment completed! Booking confirmed.");
        loadBookings();
        return;
      }

      toast.info("Checkout initiated. Waiting for payment confirmation.");
      loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not launch payment checkout");
    } finally {
      setPayingBookingId(null);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: reviewTarget.service.id,
          bookingId: reviewTarget.id,
          rating,
          comment,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error || "Failed to submit review");
        return;
      }
      toast.success("Review submitted! Thank you.");
      setReviewTarget(null);
      setComment("");
      loadBookings();
    } finally {
      setSubmitting(false);
    }
  }

  async function offerToStaff(bookingId: string, staffOfferAction: "OFFER" | "CANCEL_OFFER") {
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffOfferAction }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Could not update job offer");
      return;
    }
    toast.success(
      staffOfferAction === "OFFER"
        ? "Job offered to all eligible active staff"
        : "Job offer cancelled"
    );
    loadBookings();
  }

  const displayedBookings =
    role !== "STAFF" || staffFilter === "all"
      ? bookings
      : bookings.filter((b) => {
          if (staffFilter === "offered") return b.staffAssignmentStatus === "OFFERED";
          if (staffFilter === "pending") return b.staffAssignmentStatus === "PENDING";
          if (staffFilter === "completed") return b.status === "COMPLETED";
          return !["COMPLETED", "CANCELLED", "EXPIRED"].includes(b.status) && b.staffAssignmentStatus === "ACCEPTED";
        });

  if (loading) {
    return (
      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardHeader>
          <Skeleton className="h-6 w-44" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl border-border/80 shadow-xs">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-primary" />
          {role === "PROVIDER"
            ? "Client Bookings"
            : role === "STAFF"
              ? "Assigned Jobs"
              : role === "ADMIN" || role === "SUPER_ADMIN"
                ? "All Platform Bookings"
                : "My Bookings"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {role === "PROVIDER" && (() => {
          const pendingConfirmations = bookings.filter((b) =>
            ["PENDING", "PAY_TO_CONFIRM", "PAID"].includes(b.status)
          );
          if (pendingConfirmations.length === 0) return null;
          return (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3.5 space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">
                  Pending Provider Confirmation ({pendingConfirmations.length})
                </p>
                <span className="text-xs text-muted-foreground">
                  Review issue &amp; contact customer before confirming
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {pendingConfirmations.slice(0, 4).map((b) => (
                  <div
                    key={`pending-${b.id}`}
                    className="min-w-0 rounded-lg border border-border/80 bg-card p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="font-semibold truncate">{b.service.title}</span>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {b.deliveryType || "ONSITE"}
                      </Badge>
                    </div>
                    <div className="text-muted-foreground break-words">
                      {b.customer.name}
                      {b.customer.phone ? ` • ${b.customer.phone}` : ""} • {formatDate(b.startDate)}
                      {b.timeSlot ? ` (${b.timeSlot})` : ""}
                    </div>
                    {b.issueDescription && (
                      <p className="text-foreground/90 line-clamp-2 break-words">
                        Issue: {b.issueDescription}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Badge variant="secondary" className={`max-w-full truncate ${statusColors[b.status] || "bg-muted"}`}>
                        {formatStatusLabel(b.status)}
                      </Badge>
                      <Button size="sm" variant="outline" className="h-7 text-xs shrink-0" onClick={() => openBookingDetails(b)}>
                        Review &amp; Confirm
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
        {role === "STAFF" && staffOffers.length > 0 && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                Automatic Booking Offers ({staffOffers.filter((o) => o.status === "PENDING").length} pending)
              </p>
              <span className="text-xs text-muted-foreground">
                First eligible staff member to accept wins the assignment
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {staffOffers.slice(0, 6).map((offer) => {
                const isPending = offer.status === "PENDING" && (nowMs === 0 || new Date(offer.expiresAt).getTime() > nowMs);
                const minsLeft = nowMs === 0 ? 1 : Math.max(0, Math.ceil((new Date(offer.expiresAt).getTime() - nowMs) / 60_000));
                return (
                  <div
                    key={offer.id}
                    className="min-w-0 rounded-lg border border-border/80 bg-card p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="font-semibold truncate">{offer.booking.service.title}</span>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {offer.booking.deliveryType}
                      </Badge>
                    </div>
                    <div className="text-muted-foreground">
                      {offer.booking.bookingNumber} • {formatDate(offer.booking.startDate)}
                      {offer.booking.timeSlot ? ` (${offer.booking.timeSlot})` : ""}
                    </div>
                    {offer.booking.issueDescription && (
                      <p className="text-foreground/90 line-clamp-2 break-words">
                        Issue: {offer.booking.issueDescription}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Badge variant="secondary" className="text-[10px]">
                        {isPending ? `${minsLeft}m left` : offer.status}
                      </Badge>
                      {isPending && (
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            className="h-7 text-xs"
                            disabled={respondingOfferId === offer.id}
                            onClick={() => respondToAutoOffer(offer, "ACCEPT")}
                          >
                            Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs text-destructive"
                            disabled={respondingOfferId === offer.id}
                            onClick={() => respondToAutoOffer(offer, "REJECT")}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {role === "STAFF" && bookings.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", `All (${bookings.length})`],
                ["offered", `Available Job Offers (${bookings.filter((b) => b.staffAssignmentStatus === "OFFERED").length})`],
                ["pending", `Pending Acceptance (${bookings.filter((b) => b.staffAssignmentStatus === "PENDING").length})`],
                ["active", `My Active Jobs (${bookings.filter((b) => b.staffAssignmentStatus === "ACCEPTED" && !["COMPLETED", "CANCELLED", "EXPIRED"].includes(b.status)).length})`],
                ["completed", `Completed (${bookings.filter((b) => b.status === "COMPLETED").length})`],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={staffFilter === key ? "default" : "outline"}
                onClick={() => setStaffFilter(key)}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
        {displayedBookings.length === 0 ? (
          <EmptyStateCard
            icon={<Calendar className="h-6 w-6" />}
            title="No bookings found yet"
            description="Your scheduled bookings and status updates will appear here."
          />
        ) : (
          <div className="space-y-4">
            {/* Mobile card layout */}
            <div className="space-y-3 md:hidden">
              {displayedBookings.map((b) => (
                <div key={b.id} className="min-w-0 rounded-xl border border-border/80 bg-card p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{b.service.title}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">{b.bookingNumber}</p>
                    </div>
                    <Badge variant="secondary" className={`shrink-0 whitespace-nowrap ${statusColors[b.status] || "bg-muted"}`}>
                      {b.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span>{role === "CUSTOMER" ? b.provider.businessName || b.provider.name : b.customer.name}</span>
                      <span className="font-semibold text-foreground">{formatCurrency(b.totalPrice)}</span>
                    </div>
                    <div>{formatDate(b.startDate)} {b.timeSlot ? `• ${b.timeSlot}` : ""}</div>
                    {(b.servicePinCode || b.serviceAddress) && (
                      <div className="truncate">
                        {b.servicePinCode ? `PIN ${b.servicePinCode}` : ""}
                        {b.servicePinCode && b.serviceAddress ? " • " : ""}
                        {b.serviceAddress || ""}
                      </div>
                    )}
                    {b.staff && (
                      <div>Staff: {b.staff.name} ({b.staffAssignmentStatus || "PENDING"})</div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/60 min-w-0">
                    {role === "CUSTOMER" && b.paymentStatus !== "PAID" && b.status !== "CANCELLED" && (
                      <Button size="sm" disabled={payingBookingId === b.id} onClick={() => handlePay(b)} className="gap-1">
                        <CreditCard className="h-3.5 w-3.5" />
                        {payingBookingId === b.id ? "Processing..." : "Pay"}
                      </Button>
                    )}
                    {role === "CUSTOMER" && ["PENDING", "PAY_TO_CONFIRM", "PAID", "CONFIRMED"].includes(b.status) && (
                      <Button size="sm" variant="outline" onClick={() => { setRescheduleTarget(b); setResDate(b.startDate.slice(0, 10)); setResSlot(b.timeSlot || RESCHEDULE_SLOTS[0]); }} className="gap-1">
                        <Clock className="h-3.5 w-3.5" /> Reschedule
                      </Button>
                    )}
                    {role === "CUSTOMER" && ["PENDING", "PAY_TO_CONFIRM"].includes(b.status) && (
                      <Button size="sm" variant="outline" onClick={() => setCancelTarget(b)}>Cancel</Button>
                    )}
                    {role === "CUSTOMER" && b.paymentStatus === "PAID" && (
                      <Button size="sm" variant="ghost" onClick={() => setRefundTarget(b)} className="gap-1">
                        <RotateCcw className="h-3.5 w-3.5" /> Refund
                      </Button>
                    )}
                    {role === "PROVIDER" && !["COMPLETED", "CANCELLED"].includes(b.status) && !b.staff && b.staffAssignmentStatus !== "OFFERED" && staffList.length > 0 && (
                      <Button size="sm" variant="outline" onClick={() => offerToStaff(b.id, "OFFER")}>Offer to Staff</Button>
                    )}
                    {role === "PROVIDER" && b.staffAssignmentStatus === "OFFERED" && (
                      <Button size="sm" variant="ghost" onClick={() => offerToStaff(b.id, "CANCEL_OFFER")}>Cancel Offer</Button>
                    )}
                    {role === "PROVIDER" && staffList.length > 0 && !["COMPLETED", "CANCELLED"].includes(b.status) && (() => {
                      const evaluated = staffList.map((st) => ({
                        st,
                        ...getStaffEligibilityForBooking(st, b),
                      }));
                      const eligibleList = evaluated.filter((x) => x.eligible);
                      const ineligibleList = evaluated.filter((x) => !x.eligible);
                      return (
                        <select aria-label="Assign staff" value={b.staff?.id || ""} onChange={(e) => e.target.value && assignStaff(b.id, e.target.value)} className="h-8 w-full max-w-full min-w-0 sm:w-auto sm:max-w-[220px] rounded-md border border-input bg-background px-2 text-xs">
                          <option value="">Assign Staff</option>
                          {eligibleList.map(({ st }) => {
                            const skillsText = st.approvedSkills?.length
                              ? ` — ${st.approvedSkills.slice(0, 2).map((s) => s.name).join(", ")}`
                              : "";
                            return (
                              <option key={st.id} value={st.id}>
                                {st.name} [{st.staffType || "REGULAR"}]{skillsText}
                              </option>
                            );
                          })}
                          {ineligibleList.length > 0 && (
                            <optgroup label="Ineligible Staff">
                              {ineligibleList.map(({ st, reason }) => (
                                <option key={st.id} value={st.id} disabled>
                                  {st.name} [{st.staffType || "REGULAR"}] ({reason})
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      );
                    })()}
                    {role === "CUSTOMER" && ["PAID", "COMPLETED"].includes(b.status) && !b.review && (
                      <Button size="sm" variant="outline" onClick={() => setReviewTarget(b)} className="gap-1">
                        <Star className="h-3.5 w-3.5" /> Review
                      </Button>
                    )}
                    {(role === "PROVIDER" || role === "ADMIN" || role === "SUPER_ADMIN") && b.status === "PENDING" && (
                      <>
                        <Button size="sm" onClick={() => updateStatus(b.id, "PAY_TO_CONFIRM")} className="gap-1"><Check className="h-3.5 w-3.5" /> Approve</Button>
                        <Button size="sm" variant="destructive" onClick={() => updateStatus(b.id, "CANCELLED")} className="gap-1"><X className="h-3.5 w-3.5" /> Decline</Button>
                      </>
                    )}
                    {(role === "PROVIDER" || role === "ADMIN" || role === "SUPER_ADMIN" || role === "STAFF") && ["PAID", "CONFIRMED"].includes(b.status) && (
                      <Button size="sm" variant="outline" onClick={() => updateStatus(b.id, "IN_PROGRESS")}>Start Job</Button>
                    )}
                    {(role === "PROVIDER" || role === "ADMIN" || role === "SUPER_ADMIN" || role === "STAFF") && ["PAID", "CONFIRMED", "IN_PROGRESS"].includes(b.status) && (
                      <Button size="sm" onClick={() => updateStatus(b.id, "COMPLETED")} className="gap-1"><Check className="h-3.5 w-3.5" /> Mark Completed</Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => openBookingDetails(b)}>Details</Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop / tablet table */}
            <div className="hidden md:block overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Booking / Service</TableHead>
                    <TableHead>{role === "CUSTOMER" ? "Provider" : "Customer"}</TableHead>
                    <TableHead>Schedule</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {displayedBookings.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="max-w-[200px]">
                        <div className="font-medium truncate">{b.service.title}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{b.bookingNumber}</div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[140px] truncate">
                        {role === "CUSTOMER"
                          ? b.provider.businessName || b.provider.name
                          : b.customer.name}
                      </TableCell>
                      <TableCell className="text-xs space-y-0.5 max-w-[190px]">
                        <div className="whitespace-nowrap">
                          {formatDate(b.startDate)} {b.timeSlot ? `• ${b.timeSlot}` : ""}
                        </div>
                        {(b.servicePinCode || b.serviceAddress) && (
                          <div className="text-[11px] text-muted-foreground truncate">
                            {b.servicePinCode ? `PIN ${b.servicePinCode}` : ""}
                            {b.servicePinCode && b.serviceAddress ? " • " : ""}
                            {b.serviceAddress || ""}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold whitespace-nowrap">
                        {formatCurrency(b.totalPrice)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <Badge
                            variant="secondary"
                            className={`whitespace-nowrap ${statusColors[b.status] || "bg-muted"}`}
                          >
                            {b.status.replaceAll("_", " ")}
                          </Badge>
                          {b.staff && (
                            <span className="text-[10px] text-muted-foreground max-w-[150px] truncate">
                              Staff: {b.staff.name} ({b.staffAssignmentStatus || "PENDING"})
                            </span>
                          )}
                          {!b.staff && b.staffAssignmentStatus === "OFFERED" && (
                            <Badge variant="outline" className="text-[10px] border-purple-400/50 text-purple-600 dark:text-purple-400">
                              Offered to Staff
                            </Badge>
                          )}
                          {!b.staff && b.staffAssignmentStatus === "REJECTED" && (
                            <span className="text-[10px] text-destructive max-w-[150px] truncate">
                              Staff declined{b.staffRejectionReason ? `: ${b.staffRejectionReason}` : ""}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end items-center gap-1.5">
                          {role === "CUSTOMER" &&
                            b.paymentStatus !== "PAID" &&
                            b.status !== "CANCELLED" && (
                              <Button
                                size="sm"
                                disabled={payingBookingId === b.id}
                                onClick={() => handlePay(b)}
                                className="gap-1"
                              >
                                <CreditCard className="h-3.5 w-3.5" />
                                {payingBookingId === b.id ? "Processing..." : "Pay"}
                              </Button>
                            )}
                          {role === "CUSTOMER" &&
                            ["PENDING", "PAY_TO_CONFIRM", "PAID", "CONFIRMED"].includes(b.status) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRescheduleTarget(b);
                                  setResDate(b.startDate.slice(0, 10));
                                  setResSlot(b.timeSlot || RESCHEDULE_SLOTS[0]);
                                }}
                                className="gap-1"
                              >
                                <Clock className="h-3.5 w-3.5" /> Reschedule
                              </Button>
                            )}
                          {role === "CUSTOMER" &&
                            ["PENDING", "PAY_TO_CONFIRM"].includes(b.status) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setCancelTarget(b)}
                              >
                                Cancel
                              </Button>
                            )}
                          {role === "CUSTOMER" && b.paymentStatus === "PAID" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setRefundTarget(b)}
                              className="gap-1"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Refund
                            </Button>
                          )}
                          {role === "PROVIDER" &&
                            !["COMPLETED", "CANCELLED"].includes(b.status) &&
                            !b.staff &&
                            b.staffAssignmentStatus !== "OFFERED" &&
                            staffList.length > 0 && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => offerToStaff(b.id, "OFFER")}
                              >
                                Offer to Staff
                              </Button>
                            )}
                          {role === "PROVIDER" && b.staffAssignmentStatus === "OFFERED" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => offerToStaff(b.id, "CANCEL_OFFER")}
                            >
                              Cancel Offer
                            </Button>
                          )}
                          {role === "PROVIDER" && staffList.length > 0 && !["COMPLETED", "CANCELLED"].includes(b.status) && (() => {
                            const evaluated = staffList.map((st) => ({
                              st,
                              ...getStaffEligibilityForBooking(st, b),
                            }));
                            const eligibleList = evaluated.filter((x) => x.eligible);
                            const ineligibleList = evaluated.filter((x) => !x.eligible);
                            return (
                              <select
                                aria-label="Assign staff"
                                value={b.staff?.id || ""}
                                onChange={(e) => e.target.value && assignStaff(b.id, e.target.value)}
                                className="h-8 max-w-[165px] rounded-md border border-input bg-background px-2 text-xs"
                              >
                                <option value="">Assign Staff</option>
                                {eligibleList.map(({ st }) => (
                                  <option key={st.id} value={st.id}>
                                    {st.name} [{st.staffType || "REGULAR"}]
                                  </option>
                                ))}
                                {ineligibleList.length > 0 && (
                                  <optgroup label="Ineligible">
                                    {ineligibleList.map(({ st, reason }) => (
                                      <option key={st.id} value={st.id} disabled>
                                        {st.name} ({reason})
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                              </select>
                            );
                          })()}
                          {role === "CUSTOMER" &&
                            ["PAID", "COMPLETED"].includes(b.status) &&
                            !b.review && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setReviewTarget(b)}
                                className="gap-1"
                              >
                                <Star className="h-3.5 w-3.5" /> Review
                              </Button>
                            )}

                          {(role === "PROVIDER" || role === "ADMIN" || role === "SUPER_ADMIN") && b.status === "PENDING" && (
                            <>
                              <Button
                                size="sm"
                                onClick={() => updateStatus(b.id, "PAY_TO_CONFIRM")}
                                className="gap-1"
                              >
                                <Check className="h-3.5 w-3.5" /> Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => updateStatus(b.id, "CANCELLED")}
                                className="gap-1"
                              >
                                <X className="h-3.5 w-3.5" /> Decline
                              </Button>
                            </>
                          )}

                          {role === "STAFF" &&
                            !["COMPLETED", "CANCELLED", "EXPIRED"].includes(b.status) &&
                            b.staffAssignmentStatus !== "ACCEPTED" && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    const r = await fetch(`/api/bookings/${b.id}`, {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ staffAction: "ACCEPT" }),
                                    });
                                    const d = await r.json();
                                    if (!r.ok) {
                                      toast.error(d.error || "Could not accept job");
                                      return;
                                    }
                                    toast.success("Job assignment accepted");
                                    loadBookings();
                                  }}
                                  className="gap-1"
                                >
                                  <Check className="h-3.5 w-3.5" />{" "}
                                  {b.staffAssignmentStatus === "OFFERED" ? "Accept Offer" : "Accept Job"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    const r = await fetch(`/api/bookings/${b.id}`, {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({
                                        staffAction: "REJECT",
                                        staffRejectionReason: "Unavailable for this slot",
                                      }),
                                    });
                                    const d = await r.json();
                                    if (!r.ok) {
                                      toast.error(d.error || "Could not decline job");
                                      return;
                                    }
                                    toast.success("Job assignment declined");
                                    loadBookings();
                                  }}
                                  className="gap-1 text-destructive"
                                >
                                  <X className="h-3.5 w-3.5" />{" "}
                                  {b.staffAssignmentStatus === "OFFERED" ? "Decline Offer" : "Reject Job"}
                                </Button>
                              </>
                            )}

                          {(role === "PROVIDER" || role === "ADMIN" || role === "SUPER_ADMIN" || role === "STAFF") &&
                            ["PAID", "CONFIRMED"].includes(b.status) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => updateStatus(b.id, "IN_PROGRESS")}
                              >
                                Start Job
                              </Button>
                            )}

                          {(role === "PROVIDER" || role === "ADMIN" || role === "SUPER_ADMIN" || role === "STAFF") &&
                            ["PAID", "CONFIRMED", "IN_PROGRESS"].includes(b.status) && (
                              <Button
                                size="sm"
                                onClick={() => updateStatus(b.id, "COMPLETED")}
                                className="gap-1"
                              >
                                <Check className="h-3.5 w-3.5" /> Mark Completed
                              </Button>
                            )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openBookingDetails(b)}
                          >
                            Details
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <Dialog open={Boolean(reviewTarget)} onOpenChange={() => setReviewTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Review {reviewTarget?.service.title}</DialogTitle>
            </DialogHeader>
            <form onSubmit={submitReview} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Rating (1 - 5)</Label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      className={`p-2 rounded-lg border ${
                        rating >= n ? "bg-amber-400/20 border-amber-400" : ""
                      }`}
                    >
                      <Star
                        className={`h-5 w-5 ${
                          rating >= n ? "fill-amber-400 text-amber-400" : "text-muted-foreground"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="review-comment">Your Review</Label>
                <Textarea
                  id="review-comment"
                  rows={4}
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share your experience with this provider..."
                />
              </div>
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? "Submitting..." : "Submit Review"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(rescheduleTarget)} onOpenChange={(o) => !o && setRescheduleTarget(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>Reschedule {rescheduleTarget?.bookingNumber}</DialogTitle></DialogHeader>
            <form onSubmit={submitReschedule} className="space-y-4">
              <div className="space-y-1.5">
                <Label>New Date</Label>
                <Input type="date" required value={resDate} onChange={(e) => setResDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>New Time Slot</Label>
                <select value={resSlot} onChange={(e) => setResSlot(e.target.value)} className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  {RESCHEDULE_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <Button type="submit" className="w-full">Confirm Reschedule</Button>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>Cancel Booking {cancelTarget?.bookingNumber}</DialogTitle></DialogHeader>
            <form onSubmit={submitCancel} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Reason for cancellation</Label>
                <Textarea rows={3} required minLength={3} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Please let us know why you need to cancel..." />
              </div>
              <Button type="submit" variant="destructive" className="w-full">Confirm Cancellation</Button>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(refundTarget)} onOpenChange={(o) => !o && setRefundTarget(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>Request Refund — {refundTarget?.bookingNumber}</DialogTitle></DialogHeader>
            <form onSubmit={submitRefundRequest} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Refund Reason</Label>
                <Textarea rows={3} required minLength={5} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Describe the issue for admin review..." />
              </div>
              <Button type="submit" className="w-full">Submit Refund Request</Button>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(historyTarget)} onOpenChange={(o) => !o && setHistoryTarget(null)}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Booking Details — {historyTarget?.bookingNumber}</DialogTitle>
            </DialogHeader>
            {detailLoading && <p className="text-xs text-muted-foreground">Loading booking details...</p>}
            {(() => {
              const d = detailPayload?.booking || historyTarget;
              if (!d) return null;
              const masked = Boolean(detailPayload?.accessContext?.customerContactMasked);
              const notifs = detailPayload?.notifications || [];
              return (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border p-3 bg-muted/20">
                    <div>
                      <span className="text-muted-foreground block">Service</span>
                      <span className="font-medium">{d.service.title}</span>
                      <Badge variant="outline" className="text-[10px] ml-1.5">
                        {d.deliveryType || "ONSITE"}
                      </Badge>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Amount &amp; Payment</span>
                      <span className="font-semibold">{formatCurrency(d.totalPrice)}</span>{" "}
                      <Badge variant="outline" className="text-[10px] ml-1">{d.paymentStatus}</Badge>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Schedule</span>
                      <span>{formatDate(d.startDate)} {d.timeSlot ? `• ${d.timeSlot}` : ""}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Booking Status</span>
                      <Badge variant="secondary" className={statusColors[d.status] || "bg-muted"}>
                        {formatStatusLabel(d.status)}
                      </Badge>
                      {d.confirmedAt && (
                        <span className="block text-[10px] text-muted-foreground mt-0.5">
                          Confirmed {formatDate(d.confirmedAt)}
                          {d.confirmationMethod ? ` via ${d.confirmationMethod.replaceAll("_", " ")}` : ""}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Provider</span>
                      <span>{d.provider.businessName || d.provider.name}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Customer</span>
                      <span>{d.customer.name}</span>
                      {!masked && d.customer.phone && (
                        <span className="block text-[11px] text-muted-foreground">
                          {d.customer.phone}
                        </span>
                      )}
                      {masked && (
                        <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                          Contact &amp; street masked until offer accepted
                        </span>
                      )}
                    </div>
                    <div className="col-span-2">
                      <span className="text-muted-foreground block">Service Address</span>
                      <span>
                        {d.deliveryType === "REMOTE"
                          ? "Remote Service (no onsite address required)"
                          : d.serviceAddress || (d.servicePinCode ? `PIN ${d.servicePinCode}` : "Not provided")}
                        {d.deliveryType !== "REMOTE" && d.serviceAddress && d.servicePinCode ? ` (PIN ${d.servicePinCode})` : ""}
                      </span>
                    </div>
                    {!masked && (d.issueDescription || d.notes) && (
                      <div className="col-span-2 space-y-1.5 border-t pt-2">
                        {d.issueDescription && (
                          <div>
                            <span className="text-muted-foreground block">Technical Issue Description</span>
                            <p className="text-foreground whitespace-pre-wrap">{d.issueDescription}</p>
                          </div>
                        )}
                        {d.notes && (
                          <div>
                            <span className="text-muted-foreground block">Customer Notes</span>
                            <p className="text-foreground whitespace-pre-wrap">{d.notes}</p>
                          </div>
                        )}
                      </div>
                    )}
                    {d.staff && (
                      <div className="col-span-2">
                        <span className="text-muted-foreground block">Assigned Staff</span>
                        <span>{d.staff.name} ({d.staffAssignmentStatus || "PENDING"})</span>
                      </div>
                    )}
                    {role === "PROVIDER" && (d.autoOfferStatus || (d.staffOffers && d.staffOffers.length > 0)) && (
                      <div className="col-span-2 border-t pt-2 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-muted-foreground">
                            Auto-Assignment:{" "}
                            <strong className="text-foreground">
                              {d.autoOfferStatus || "NONE"}
                            </strong>
                            {d.autoOfferStatus === "SCHEDULED" && d.autoOfferScheduledAt
                              ? ` (scheduled ${new Date(d.autoOfferScheduledAt).toLocaleTimeString()})`
                              : ""}
                          </span>
                          {(d.autoOfferStatus === "SCHEDULED" || d.autoOfferStatus === "OFFERS_SENT") && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-6 text-[11px]"
                              onClick={() => cancelAutoOffersForBooking(d.id)}
                            >
                              Cancel Auto-Offers
                            </Button>
                          )}
                        </div>
                        {d.staffOffers && d.staffOffers.length > 0 && (
                          <div className="space-y-1">
                            {d.staffOffers.map((so) => (
                              <div key={so.id} className="flex items-center justify-between text-[11px] rounded border px-2 py-1">
                                <span>
                                  {so.staffMember.name} [{so.staffMember.staffType}] (Attempt #{so.attempt})
                                </span>
                                <Badge variant="outline" className="text-[10px]">
                                  {so.status}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {role === "PROVIDER" && !["COMPLETED", "CANCELLED", "EXPIRED"].includes(d.status) && (() => {
                    const telHref = buildTelHref(d.customer.phone);
                    const waHref = buildWhatsAppHref(d.customer.phone, d.bookingNumber, d.service.title);
                    const canConfirm = !["CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "EXPIRED"].includes(d.status);
                    return (
                      <div className="rounded-lg border p-3 space-y-3 bg-muted/10">
                        <div className="space-y-1.5">
                          <p className="font-semibold text-xs">Contact Customer</p>
                          <div className="flex flex-wrap gap-2">
                            {telHref ? (
                              <a
                                href={telHref}
                                onClick={() => setConfirmMethod("PHONE")}
                                className="inline-flex items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
                              >
                                <Phone className="h-3.5 w-3.5" /> Call Customer
                              </a>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-dashed px-2.5 py-1.5 text-xs text-muted-foreground">
                                <Phone className="h-3.5 w-3.5" /> No phone number
                              </span>
                            )}
                            {waHref && (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setConfirmMethod("WHATSAPP")}
                                className="inline-flex items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
                              >
                                WhatsApp
                              </a>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={openingChat}
                              onClick={() => openInAppChat(d)}
                              className="h-7 gap-1.5 text-xs"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              {openingChat ? "Opening..." : "Crescent Chat"}
                            </Button>
                          </div>
                        </div>

                        {canConfirm && (
                          <div className="space-y-2 border-t pt-2.5">
                            <p className="font-semibold text-xs">Confirm Appointment</p>
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                [
                                  ["PHONE", "Phone"],
                                  ["WHATSAPP", "WhatsApp"],
                                  ["IN_APP_CHAT", "Crescent Chat"],
                                ] as const
                              ).map(([m, label]) => (
                                <Button
                                  key={m}
                                  type="button"
                                  size="sm"
                                  variant={confirmMethod === m ? "default" : "outline"}
                                  onClick={() => setConfirmMethod(m)}
                                  className="h-7 text-xs"
                                >
                                  {label}
                                </Button>
                              ))}
                            </div>
                            <Input
                              placeholder="Optional internal confirmation note (hidden from customer)"
                              value={confirmNote}
                              onChange={(e) => setConfirmNote(e.target.value)}
                              className="h-8 text-xs"
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={confirming}
                              onClick={() => confirmAppointment(d)}
                              className="w-full gap-1.5"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {confirming ? "Confirming..." : `Confirm Appointment (${confirmMethod.replaceAll("_", " ")})`}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="space-y-2">
                    <p className="font-semibold text-xs">Status History</p>
                    {!d.statusHistory?.length ? (
                      <p className="text-muted-foreground">No status history recorded yet.</p>
                    ) : (
                      d.statusHistory.map((h, i) => (
                        <div key={i} className="rounded-lg border p-2.5 space-y-1">
                          <div className="flex items-center justify-between font-medium">
                            <span>{h.note || h.status}</span>
                            <Badge variant="outline" className="text-[10px]">
                              {h.actorRole || "SYSTEM"}
                            </Badge>
                          </div>
                          {h.at && <p className="text-muted-foreground">{formatDate(h.at, true)}</p>}
                        </div>
                      ))
                    )}
                  </div>

                  {notifs.length > 0 && (
                    <div className="space-y-2">
                      <p className="font-semibold text-xs">Related Notifications</p>
                      {notifs.map((n) => (
                        <div key={n.id} className="rounded-lg border p-2.5 space-y-0.5">
                          <p className="font-medium">{n.title}</p>
                          <p className="text-muted-foreground">{n.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
