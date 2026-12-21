import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser } from "@/lib/clubs/actor-club";

export async function previewClubIdFromSession(): Promise<number | null> {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    return await clubIdForUser(createServiceClient(), user.id);
  } catch {
    return null;
  }
}
