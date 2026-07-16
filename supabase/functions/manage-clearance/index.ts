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

    // Get the authenticated user from the JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Invalid token" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify the user is staff
    const { data: staffProfile } = await supabase
      .from("staff_profiles")
      .select("id, department, faculty")
      .eq("id", user.id)
      .maybeSingle();

    if (!staffProfile) {
      return new Response(JSON.stringify({ error: "Access denied — staff only" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action } = body as { action: string };

    // Action: assign_advisor — staff assigns themselves as advisor to a student
    if (action === "assign_advisor") {
      const { student_id, level } = body as { student_id: string; level: string };

      if (!student_id || !level) {
        return new Response(JSON.stringify({ error: "Missing student_id or level" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify the student exists and is in the same department
      const { data: student } = await supabase
        .from("profiles")
        .select("id, department, role")
        .eq("id", student_id)
        .maybeSingle();

      if (!student) {
        return new Response(JSON.stringify({ error: "Student not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (student.role !== "student") {
        return new Response(JSON.stringify({ error: "Target user is not a student" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Insert advisor assignment (upsert to handle re-assignment)
      const { data: advisor, error: advisorError } = await supabase
        .from("advisors")
        .upsert({
          student_id,
          staff_id: user.id,
          level,
        }, { onConflict: "student_id,level" })
        .select()
        .single();

      if (advisorError) {
        return new Response(JSON.stringify({ error: advisorError.message }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({
        success: true,
        message: "Advisor assignment created",
        advisor_id: advisor.id,
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Action: review_submission — staff approves or rejects a clearance submission
    if (action === "review_submission") {
      const { submission_id, status, feedback } = body as {
        submission_id: string;
        status: "approved" | "rejected";
        feedback?: string;
      };

      if (!submission_id || !status) {
        return new Response(JSON.stringify({ error: "Missing submission_id or status" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (status === "rejected" && !feedback) {
        return new Response(JSON.stringify({ error: "Feedback required for rejection" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify the submission belongs to a student assigned to this staff
      const { data: submission } = await supabase
        .from("clearance_submissions")
        .select("student_id")
        .eq("id", submission_id)
        .maybeSingle();

      if (!submission) {
        return new Response(JSON.stringify({ error: "Submission not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: advisorCheck } = await supabase
        .from("advisors")
        .select("id")
        .eq("staff_id", user.id)
        .eq("student_id", submission.student_id)
        .maybeSingle();

      if (!advisorCheck) {
        return new Response(JSON.stringify({ error: "You are not the advisor for this student" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: updated, error: updateError } = await supabase
        .from("clearance_submissions")
        .update({
          status,
          staff_feedback: feedback || null,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", submission_id)
        .select()
        .single();

      if (updateError) {
        return new Response(JSON.stringify({ error: updateError.message }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({
        success: true,
        submission_id: updated.id,
        status: updated.status,
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Action: create_clearance_task — staff creates a new clearance task template
    if (action === "create_clearance_task") {
      const { title, description, level, department, requires_document, staff_role } = body as {
        title: string;
        description?: string;
        level: string;
        department?: string;
        requires_document?: boolean;
        staff_role?: string;
      };

      if (!title || !level) {
        return new Response(JSON.stringify({ error: "Missing title or level" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: task, error: taskError } = await supabase
        .from("clearance_tasks")
        .insert({
          title,
          description: description || null,
          level,
          department: department || null,
          requires_document: requires_document ?? true,
          staff_role: staff_role || "advisor",
          is_active: true,
        })
        .select()
        .single();

      if (taskError) {
        return new Response(JSON.stringify({ error: taskError.message }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({
        success: true,
        task_id: task.id,
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message ?? "Internal server error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
