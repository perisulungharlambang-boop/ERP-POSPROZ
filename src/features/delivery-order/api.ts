import { getSupabase } from '@/src/lib/supabase';
import type { DeliveryOrder, DeliveryOrderItem } from '@/src/types/database';
import {
  postDeliveryOrderSchema,
  type PostDeliveryOrderPayload,
} from '@/src/features/delivery-order/schema';

export interface DeliveryOrderWithItems extends DeliveryOrder {
  items: DeliveryOrderItem[];
}

export async function fetchDeliveryOrders(): Promise<DeliveryOrderWithItems[]> {
  const supabase = getSupabase();
  const [doRes, itemsRes] = await Promise.all([
    supabase
      .from('delivery_orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('delivery_order_items').select('*'),
  ]);

  if (doRes.error) throw doRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const items = (itemsRes.data ?? []) as DeliveryOrderItem[];
  return ((doRes.data ?? []) as DeliveryOrder[]).map((order) => ({
    ...order,
    items: items.filter((item) => item.delivery_order_id === order.id),
  }));
}

export async function submitPostDeliveryOrder(
  rawPayload: PostDeliveryOrderPayload,
): Promise<void> {
  const payload = postDeliveryOrderSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { error } = await supabase.rpc('post_delivery_order', {
    p_do_id: payload.p_do_id,
    p_items: payload.p_items,
  });

  if (error) throw error;
}
