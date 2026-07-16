import { createClient } from "npm:@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const body = await req.json();
    const { reference, user_id, fee_item_ids } = body as {
      reference: string;
      user_id: string;
      fee_item_ids: string[];
    };

    if (!reference || !user_id || !fee_item_ids || !Array.isArray(fee_item_ids) || fee_item_ids.length === 0) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: reference, user_id, fee_item_ids" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Verify the transaction with Paystack
    const paystackSecretKey = Deno.env.get("PAYSTACK_SECRET_KEY");
    if (!paystackSecretKey) {
      return new Response(
        JSON.stringify({ error: "Paystack secret key not configured on the server." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const verifyResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${paystackSecretKey}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (!verifyResponse.ok) {
      return new Response(
        JSON.stringify({ error: `Paystack verification request failed: ${verifyResponse.status}` }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const verifyData = await verifyResponse.json();

    if (!verifyData.status || verifyData.data.status !== "success") {
      return new Response(
        JSON.stringify({ error: "Payment not successful", paystack_status: verifyData.data?.status }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const paystackAmountKobo = verifyData.data.amount;
    const paystackTransactionId = String(verifyData.data.id);

    // 2. Fetch fee items from database
    const { data: feeItems, error: feeError } = await supabase
      .from("fee_items")
      .select("*")
      .in("id", fee_item_ids);

    if (feeError || !feeItems || feeItems.length === 0) {
      return new Response(
        JSON.stringify({ error: "Failed to fetch fee items" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const expectedTotalKobo = feeItems.reduce((sum, f) => sum + Math.round(f.amount * 100), 0);

    if (paystackAmountKobo !== expectedTotalKobo) {
      return new Response(
        JSON.stringify({
          error: "Amount mismatch",
          expected: expectedTotalKobo,
          actual: paystackAmountKobo,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Check for duplicate payment with this reference
    const { data: existing } = await supabase
      .from("payments")
      .select("id")
      .eq("reference", reference)
      .maybeSingle();

    if (existing) {
      return new Response(
        JSON.stringify({ error: "Payment with this reference already exists", payment_id: existing.id }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 4. Fetch student profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, matric_number")
      .eq("id", user_id)
      .maybeSingle();

    // 5. Insert payment record
    const totalNaira = feeItems.reduce((sum, f) => sum + f.amount, 0);

    const { data: payment, error: paymentError } = await supabase
      .from("payments")
      .insert({
        user_id,
        reference,
        total_amount: totalNaira,
        status: "success",
        provider: "paystack",
        paystack_transaction_id: paystackTransactionId,
        verified_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (paymentError) {
      return new Response(
        JSON.stringify({ error: `Failed to create payment record: ${paymentError.message}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. Insert payment splits
    const splits = feeItems.map((fee) => ({
      payment_id: payment.id,
      fee_item_id: fee.id,
      amount: fee.amount,
      recipient_account: fee.recipient_account,
      status: "success",
    }));

    const { error: splitError } = await supabase.from("payment_splits").insert(splits);

    if (splitError) {
      return new Response(
        JSON.stringify({ error: `Failed to create payment splits: ${splitError.message}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 7. Create receipt notifications for staff
    const notifications = feeItems
      .filter((fee) => fee.staff_email)
      .map((fee) => ({
        payment_id: payment.id,
        fee_item_id: fee.id,
        student_name: profile?.full_name ?? "Unknown",
        student_matric: profile?.matric_number ?? "Unknown",
        staff_name: fee.staff_name!,
        staff_email: fee.staff_email!,
        fee_name: fee.name,
        amount: fee.amount,
        status: "delivered" as const,
      }));

    let notificationCount = 0;
    if (notifications.length > 0) {
      const { error: notifError } = await supabase.from("receipt_notifications").insert(notifications);
      if (notifError) {
        console.error("Failed to create notifications:", notifError.message);
      } else {
        notificationCount = notifications.length;
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        payment_id: payment.id,
        reference: payment.reference,
        total_amount: totalNaira,
        splits_created: splits.length,
        notifications_created: notificationCount,
        verified: true,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message ?? "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
