import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const users = [
    { email: "hari@sr.com", password: "Test1234!", full_name: "Hari", role: "admin" },
    { email: "sudheer@sr.com", password: "Test1234!", full_name: "Sudheer", role: "admin" },
    { email: "manager1@sr.com", password: "Test1234!", full_name: "Prasad (Manager)", role: "manager" },
    { email: "supervisor1@sr.com", password: "Test1234!", full_name: "Ravi (Supervisor)", role: "supervisor" },
    { email: "supervisor2@sr.com", password: "Test1234!", full_name: "Kumar (Supervisor)", role: "supervisor" },
  ];

  const results = [];
  for (const u of users) {
    // Check if user exists
    const { data: existing } = await supabase.auth.admin.listUsers();
    const exists = existing?.users?.find(eu => eu.email === u.email);
    if (exists) {
      results.push({ email: u.email, status: "already exists" });
      continue;
    }

    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: { full_name: u.full_name },
    });
    if (error) {
      results.push({ email: u.email, status: "error", error: error.message });
    } else {
      results.push({ email: u.email, status: "created", id: data.user.id });
    }
  }

  return new Response(JSON.stringify({ results }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
