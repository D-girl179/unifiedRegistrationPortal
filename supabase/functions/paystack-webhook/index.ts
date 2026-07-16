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

    const paystackSecretKey = Deno.env.get("PAYSTACK_SECRET_KEY");
    if (!paystackSecretKey) {
      return new Response(
        JSON.stringify({ error: "Paystack secret key not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const event = await req.json();

    // Verify the event by fetching it from Paystack
    // Paystack sends the event ID; we re-verify to prevent spoofing
    if (!event.event || !event.data?.reference) {
      return new Response(
        JSON.stringify({ error: "Invalid webhook payload" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Re-verify the transaction with Paystack to ensure authenticity
    const reference = event.data.reference;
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
      console.error("Webhook: Paystack verification failed", verifyResponse.status);
      return new Response(
        JSON.stringify({ error: "Verification failed" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const verifyData = await verifyResponse.json();

    // Only process successful charges
    if (event.event === "charge.success" && verifyData.data.status === "success") {
      const paymentReference = verifyData.data.reference;
      const paystackTransactionId = String(verifyData.data.id);

      // Check if payment already exists (idempotency)
      const { data: existing } = await supabase
        .from("payments")
        .select("id, status")
        .eq("reference", paymentReference)
        .maybeSingle();

      if (existing) {
        // Payment already processed — update verified status if not yet verified
        if (!existing.status || existing.status === "pending") {
          await supabase
            .from("payments")
            .update({
              status: "success",
              paystack_transaction_id: paystackTransactionId,
              verified_at: new Date().toISOString(),
            })
            .eq("id", existing.id);
        }
        return new Response(
          JSON.stringify({ received: true, message: "Payment already processed" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Payment not found — this can happen if the client hasn't created the
      // pre-payment record yet. Log it for manual reconciliation.
      console.log("Webhook: Payment not found for reference", paymentReference);
      return new Response(
        JSON.stringify({ received: true, message: "Payment reference not found — pending client creation" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (event.event === "transfer.success" || event.event === "transfer.failed") {
      // Log transfer events for audit
      console.log("Transfer event received:", event.event, reference);
    }

    // Acknowledge all other events
    return new Response(
      JSON.stringify({ received: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Webhook error:", err.message);
    return new Response(
      JSON.stringify({ error: err.message ?? "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
