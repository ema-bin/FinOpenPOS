// app/api/players/route.ts
export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server';
import { createRepositories } from '@/lib/repository-factory';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { clubIdForUser } from '@/lib/clubs/actor-club';
import { assertWithinPlan, planLimitResponse } from '@/lib/clubs/plan-limits';
import { clubAccountOverview } from '@/lib/player-accounts/admin';

import type { PlayerStatusFilter } from "@/models/db/player";

export async function GET(request: Request) {
  try {
    const repos = await createRepositories();
    const url = new URL(request.url);
    const onlyActiveParam = url.searchParams.get('onlyActive');
    const onlyActive = onlyActiveParam === null ? true : onlyActiveParam === 'true';
    const rawStatusParam = url.searchParams.get('status');
    const normalizedStatusParam = rawStatusParam?.toLowerCase();
    const allowedStatuses: PlayerStatusFilter[] = ["active", "inactive", "all"];
    const requestedStatus =
      normalizedStatusParam &&
      allowedStatuses.includes(normalizedStatusParam as PlayerStatusFilter)
        ? (normalizedStatusParam as PlayerStatusFilter)
        : null;
    const effectiveStatus: PlayerStatusFilter =
      requestedStatus ?? (onlyActive ? "active" : "all");
    const search = url.searchParams.get('q')?.trim();

    const rawCategory = url.searchParams.get('category')?.trim();
    let category: "all" | "none" | number = "all";
    if (rawCategory === "none") {
      category = "none";
    } else if (rawCategory && rawCategory !== "all") {
      const parsed = Number(rawCategory);
      if (Number.isInteger(parsed) && parsed > 0) category = parsed;
    }

    const accountFilter = url.searchParams.get('account')?.trim() || "all";
    let includeIds: number[] | undefined;
    let excludeIds: number[] | undefined;
    if (accountFilter !== "all") {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      const service = createServiceClient();
      const clubId = await clubIdForUser(service, user.id);
      const overview = await clubAccountOverview(clubId);
      const entries = Object.entries(overview.players ?? {});
      if (accountFilter === "unlinked") {
        excludeIds = entries
          .filter(([, info]) => info.badge && info.badge !== "unlinked")
          .map(([id]) => Number(id))
          .filter((id) => Number.isInteger(id));
      } else {
        includeIds = entries
          .filter(([, info]) => info.badge === accountFilter)
          .map(([id]) => Number(id))
          .filter((id) => Number.isInteger(id));
      }
    }

    const pageParam = url.searchParams.get('page');
    const limitParam = url.searchParams.get('limit');
    if (pageParam !== null || limitParam !== null) {
      const page = pageParam ? Number(pageParam) : 1;
      const limit = limitParam ? Number(limitParam) : 25;
      const result = await repos.players.findPaginated({
        status: effectiveStatus,
        search: search ?? undefined,
        category,
        includeIds,
        excludeIds,
        page: Number.isFinite(page) ? page : 1,
        limit: Number.isFinite(limit) ? limit : 25,
      });
      return NextResponse.json(result);
    }

    const players = await repos.players.findAll({
      status: effectiveStatus,
      search: search ?? undefined,
      category,
      includeIds,
      excludeIds,
    });

    return NextResponse.json(players);
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('GET /players error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const repos = await createRepositories();
    const body = await request.json();
    
    const first_name = String(body.first_name ?? '').trim();
    if (!first_name) {
      return NextResponse.json({ error: 'First Name is required' }, { status: 400 });
    }

    const last_name = String(body.last_name ?? '').trim();
    if (!last_name) {
      return NextResponse.json({ error: 'Last Name is required' }, { status: 400 });
    }

    const phone = String(body.phone ?? '').trim();
    if (!phone) {
      return NextResponse.json({ error: 'Phone is required' }, { status: 400 });
    }

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, user.id);
    await assertWithinPlan(service, clubId, 'players', 1);

    const player = await repos.players.create({
      first_name,
      last_name,
      phone: body.phone ?? null,
      status: body.status === 'inactive' ? 'inactive' : 'active',
      city: body.city ?? null,
      category_id: body.category_id ?? null,
      female_category_id: body.female_category_id ?? null,
      gender: body.gender ?? null,
    });

    return NextResponse.json(player, { status: 201 });
  } catch (error) {
    const limited = planLimitResponse(error);
    if (limited) return limited;
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('POST /players error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
