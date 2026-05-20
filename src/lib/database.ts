import { supabase } from "@/integrations/supabase/client";
import { appConfig } from "@/lib/appConfig";

export const database = supabase;
export const activeDatabaseProvider = appConfig.databaseProvider;