import { createClient } from "@supabase/supabase-js";
import { createControlApiHandler } from "./handler.ts";

Deno.serve(createControlApiHandler({
  createClient,
  getEnv: (name) => Deno.env.get(name),
  randomUUID: () => crypto.randomUUID(),
}));
