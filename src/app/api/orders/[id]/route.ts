export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server';
import { createRepositories } from '@/lib/repository-factory';
import { createClient } from '@/lib/supabase/server';
import { enrichOrderWithPaymentSummary } from '@/lib/order-response-with-payments';
import type { OrderForPaymentResponse } from '@/lib/order-response-with-payments';
import { assertRequestModule } from "@/lib/clubs/modules";

type RouteParams = { params: { id: string } };

export async function GET(_request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const repos = await createRepositories();
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const orderId = Number(params.id);

    if (Number.isNaN(orderId)) {
      return NextResponse.json({ error: 'Invalid order id' }, { status: 400 });
    }

    const order = await repos.orders.findByIdWithItems(orderId);
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const payload = await enrichOrderWithPaymentSummary(
      supabase,
      order as unknown as OrderForPaymentResponse
    );

    return NextResponse.json(payload);
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('GET /orders/[id] error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const repos = await createRepositories();
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const orderId = Number(params.id);

    if (Number.isNaN(orderId)) {
      return NextResponse.json({ error: 'Invalid order id' }, { status: 400 });
    }

    const body = await request.json();

    // Verificar que la orden existe
    const order = await repos.orders.findById(orderId);
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // Si se están actualizando items, la orden debe estar abierta
    if (body.items && order.status !== 'open') {
      return NextResponse.json(
        { error: 'Cannot modify items of a non-open order' },
        { status: 400 }
      );
    }

    // Actualizar items si vienen en el body
    if (body.items && Array.isArray(body.items)) {
      await repos.orders.updateOrderItems(orderId, body.items);
    }

    // Actualizar otros campos si vienen en el body
    const updateFields: any = {};
    if (body.status !== undefined) {
      updateFields.status = body.status;
    }
    if (body.payment_method_id !== undefined) {
      updateFields.payment_method_id = body.payment_method_id;
    }

    if (Object.keys(updateFields).length > 0) {
      await repos.orders.update(orderId, updateFields);
    }

    // Obtener la orden actualizada con items
    const updatedOrder = await repos.orders.findByIdWithItems(orderId);
    if (!updatedOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const payload = await enrichOrderWithPaymentSummary(
      supabase,
      updatedOrder as unknown as OrderForPaymentResponse
    );

    return NextResponse.json(payload);
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('PATCH /orders/[id] error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
