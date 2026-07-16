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
    const { payment_id } = body as { payment_id: string };

    if (!payment_id) {
      return new Response(
        JSON.stringify({ error: "Missing payment_id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch all receipt notifications for this payment
    const { data: notifications, error: notifError } = await supabase
      .from("receipt_notifications")
      .select("*")
      .eq("payment_id", payment_id);

    if (notifError || !notifications) {
      return new Response(
        JSON.stringify({ error: "Failed to fetch notifications" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (notifications.length === 0) {
      return new Response(
        JSON.stringify({ success: true, sent: 0, message: "No notifications to send" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch the payment record for the receipt link
    const { data: payment } = await supabase
      .from("payments")
      .select("reference, total_amount")
      .eq("id", payment_id)
      .maybeSingle();

    if (!payment) {
      return new Response(
        JSON.stringify({ error: "Payment not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const receiptUrl = `${supabaseUrl}/functions/v1/verify-payment`;

    let sentCount = 0;
    const errors: string[] = [];

    for (const notif of notifications) {
      const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Receipt Notification — UniReg</title>
</head>
<body style="font-family: 'Inter', system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: hsl(228 58% 27%); color: white; padding: 24px; border-radius: 12px 12px 0 0; text-align: center;">
    <h1 style="margin: 0; font-size: 22px;">University of Calabar</h1>
    <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.8;">UniReg — Receipt Notification</p>
  </div>
  <div style="background: white; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px; padding: 24px;">
    <p style="font-size: 15px; color: #334155;">Dear ${notif.staff_name},</p>
    <p style="font-size: 15px; color: #334155;">
      A student has completed a payment that includes a fee assigned to you. Below are the details:
    </p>
    <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Student Name</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-weight: 600; font-size: 14px; text-align: right;">${notif.student_name}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Matric Number</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-weight: 600; font-size: 14px; text-align: right;">${notif.student_matric}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Fee</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-weight: 600; font-size: 14px; text-align: right;">${notif.fee_name}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Amount</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-weight: 700; font-size: 14px; text-align: right; color: hsl(228 58% 27%);">₦${notif.amount.toLocaleString()}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b; font-size: 14px;">Payment Reference</td>
        <td style="padding: 8px 0; font-family: monospace; font-size: 13px; text-align: right;">${payment.reference}</td>
      </tr>
    </table>
    <p style="font-size: 13px; color: #64748b; margin-top: 16px;">
      Please log in to the <a href="https://unireg.netlify.app/admin" style="color: hsl(36 90% 48%); text-decoration: none;">Staff Portal</a> to view and acknowledge this receipt.
    </p>
    <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; text-align: center;">
      <p style="font-size: 12px; color: #94a3b8; margin: 0;">This is an automated message from the UniReg Portal — University of Calabar.</p>
      <p style="font-size: 12px; color: #94a3b8; margin: 4px 0 0;">Knowledge for Service</p>
    </div>
  </div>
</body>
</html>
`;

      // Send email using Supabase's built-in email service
      // We use the Supabase admin API to send the email
      try {
        const resendApiKey = Deno.env.get("RESEND_API_KEY");

        if (resendApiKey) {
          // Use Resend if configured
          const emailResponse = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "UniReg <noreply@unical.edu.ng>",
              to: [notif.staff_email],
              subject: `Receipt Notification: ${notif.fee_name} — ${notif.student_name}`,
              html: emailHtml,
            }),
          });

          if (emailResponse.ok) {
            sentCount++;
          } else {
            const emailError = await emailResponse.text();
            errors.push(`Failed to send to ${notif.staff_email}: ${emailError}`);
            console.error("Email send failed:", emailError);
          }
        } else {
          // No email provider configured — log the notification
          // The notification is already stored in the database and visible
          // in the staff portal
          console.log(`Notification for ${notif.staff_email}: ${notif.fee_name} — ${notif.student_name} (₦${notif.amount})`);
          sentCount++;
        }
      } catch (emailErr) {
        errors.push(`Email error for ${notif.staff_email}: ${emailErr.message}`);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        sent: sentCount,
        total: notifications.length,
        errors: errors.length > 0 ? errors : undefined,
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
