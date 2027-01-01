export const dynamic = 'force-dynamic'
import { publicFailureMessage } from "@/lib/api-error";
import { NextResponse } from "next/server";
import { createRepositories } from "@/lib/repository-factory";
import { createClient } from "@/lib/supabase/server";
import {
  enrichOrderWithPaymentSummary,
  type OrderForPaymentResponse,
} from "@/lib/order-response-with-payments";
import { assertRequestModule } from "@/lib/clubs/modules";
import { assertClubCanCreate, planLimitResponse } from "@/lib/clubs/plan-limits";

type RouteParams = { params: { id: string } };

// 🚀 POST /api/orders/:id/items
// body: { productId, quantity }
export async function POST(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    await assertClubCanCreate();
    const repos = await createRepositories();
    const orderId = Number(params.id);
    
    if (Number.isNaN(orderId)) {
      return NextResponse.json({ error: "Invalid order id" }, { status: 400 });
    }

    const body = await request.json();
    const productId = Number(body.productId);
    const quantity = Number(body.quantity);

    if (!productId || Number.isNaN(productId)) {
      return NextResponse.json({ error: "Invalid productId" }, { status: 400 });
    }
    if (!quantity || Number.isNaN(quantity) || quantity <= 0) {
      return NextResponse.json({ error: "Invalid quantity" }, { status: 400 });
    }

    // Verify order exists and is open
    const order = await repos.orders.findById(orderId);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.status !== "open") {
      return NextResponse.json(
        { error: "Cannot modify a non-pending order" },
        { status: 400 }
      );
    }

    // Get product price
    const product = await repos.products.findById(productId);
    if (!product) {
      return NextResponse.json(
        { error: "Product not found" },
        { status: 404 }
      );
    }

    // Create order item
    await repos.orderItems.create({
      order_id: orderId,
      product_id: productId,
      quantity,
      unit_price: product.price,
    });

    // Recalculate total
    const total = await repos.orderItems.calculateOrderTotal(orderId);
    await repos.orders.update(orderId, { total_amount: total });

    // Return updated order (incluye pagos parciales como GET /orders/[id])
    const updatedOrder = await repos.orders.findByIdWithItems(orderId);
    if (!updatedOrder) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const supabase = createClient();
    const payload = await enrichOrderWithPaymentSummary(
      supabase,
      updatedOrder as unknown as OrderForPaymentResponse
    );
    return NextResponse.json(payload);
  } catch (error) {
    const limited = planLimitResponse(error);
    if (limited) return limited;
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error("POST /orders/:id/items error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
