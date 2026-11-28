import {
  getEvalVariant,
  updateEvalVariant,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { EvalRatings } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

const RATING_KEYS = ["overall", "continuity", "prose", "foreshadow"] as const;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const variant = getEvalVariant(id);
    if (!variant) return fail("评测方案不存在。", 404);

    const body = await readBody(req);
    const nextRatings: EvalRatings = { ...variant.ratings };
    const rawRatings =
      body.ratings && typeof body.ratings === "object"
        ? (body.ratings as Record<string, unknown>)
        : {};

    for (const key of RATING_KEYS) {
      if (!(key in rawRatings)) continue;
      const value = rawRatings[key];
      if (value === null || value === 0 || value === "") {
        delete nextRatings[key];
        continue;
      }
      const numeric = Number(value);
      if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 5) {
        nextRatings[key] = Math.round(numeric);
      }
    }

    const notes =
      body.notes !== undefined ? str(body.notes).slice(0, 2000) : undefined;

    updateEvalVariant(id, {
      ratings: nextRatings,
      ...(notes !== undefined ? { notes } : {}),
    });
    return ok({ success: true, ratings: nextRatings });
  } catch (error) {
    return jsonError(error, "保存评测评分失败。");
  }
}
