export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { playerNotificationCopy } from "@/lib/push/booking-copy";
import { listOwnAcceptedNotifications } from "@/lib/push/store";

export async function GET() {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    const rows = await listOwnAcceptedNotifications(session.user.id);
    const notifications = rows.flatMap((row) => {
      const copy = playerNotificationCopy(row.notificationId, row.type);
      if (!copy) return [];
      return [
        {
          id: row.notificationId,
          type: row.type,
          title: copy.title,
          body: copy.body,
          url: copy.url,
          createdAt: row.createdAt,
        },
      ];
    });
    return NextResponse.json({ notifications });
  } catch (error) {
    return playerApiError(error);
  }
}
