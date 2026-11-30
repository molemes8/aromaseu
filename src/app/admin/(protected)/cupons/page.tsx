import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CouponRow } from "@/types/database";
import { CouponsManager, type AdminCouponItem } from "./CouponsManager";

export const metadata: Metadata = {
  title: "Cupons",
};

export default async function AdminCuponsPage() {
  await requireAdmin("page");
  const db = requireSupabaseAdminClient();

  const [couponsRes, ordersWithCouponsRes] = await Promise.all([
    db.from("coupons").select("*").order("created_at", { ascending: false }),
    db
      .from("orders")
      .select("coupon_id, coupon_code")
      .or("coupon_id.not.is.null,coupon_code.not.is.null"),
  ]);

  const countById = new Map<string, number>();
  const countByCode = new Map<string, number>();

  for (const row of ordersWithCouponsRes.data ?? []) {
    if (row.coupon_id) {
      countById.set(row.coupon_id, (countById.get(row.coupon_id) ?? 0) + 1);
    }
    if (row.coupon_code) {
      const normalized = row.coupon_code.trim().toUpperCase();
      countByCode.set(normalized, (countByCode.get(normalized) ?? 0) + 1);
    }
  }

  const coupons: AdminCouponItem[] = ((couponsRes.data ?? []) as CouponRow[]).map((c) => ({
    id: c.id,
    code: c.code,
    discount_type: c.discount_type,
    discount_value: c.discount_value,
    min_order_cents: c.min_order_cents,
    max_uses: c.max_uses,
    uses_count: c.uses_count,
    starts_at: c.starts_at,
    expires_at: c.expires_at,
    is_active: c.is_active,
    ordersCount: Math.max(countById.get(c.id) ?? 0, countByCode.get(c.code) ?? 0),
  }));

  return <CouponsManager coupons={coupons} />;
}
