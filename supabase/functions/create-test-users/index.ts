import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const users = [
    { email: "admin@test.com", password: "Admin@123", name: "Admin User", role: "admin" },
    { email: "manager@test.com", password: "Manager@123", name: "Manager User", role: "manager" },
    { email: "supervisor@test.com", password: "Super@123", name: "Supervisor User", role: "supervisor" },
  ];

  const results = [];

  for (const u of users) {
    // Check if user exists
    const { data: existingUsers } = await supabase.auth.admin.listUsers();
    const existing = existingUsers?.users?.find((eu: any) => eu.email === u.email);
    
    if (existing) {
      // Update role
      await supabase.from("user_roles").delete().eq("user_id", existing.id);
      await supabase.from("user_roles").insert({ user_id: existing.id, role: u.role });
      await supabase.from("profiles").upsert({ id: existing.id, full_name: u.name, email: u.email });
      results.push({ email: u.email, status: "updated", role: u.role });
      continue;
    }

    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: { full_name: u.name },
    });

    if (error) {
      results.push({ email: u.email, error: error.message });
      continue;
    }

    // The trigger handle_new_user should create profile and role
    // But we need to override the role for admin/manager
    if (u.role !== "supervisor" && data.user) {
      await supabase.from("user_roles").update({ role: u.role }).eq("user_id", data.user.id);
    }

    results.push({ email: u.email, status: "created", role: u.role });
  }

  return new Response(JSON.stringify({ results }), {
    headers: { "Content-Type": "application/json" },
  });
});
