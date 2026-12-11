import { supabase } from '@/lib/supabase';

export async function createNotification(
  type: string,
  message: string,
  actorId: string,
  targetId?: string
) {
  const { error } = await supabase
    .from('admin_notifications')
    .insert({ type, message, actor_id: actorId, target_id: targetId ?? null });
  if (error) throw error;
}
