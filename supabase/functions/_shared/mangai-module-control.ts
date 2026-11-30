export type ModuleControlRow = { module_key: string; enabled: boolean };

type ModuleControlQueryResult = {
  data: ModuleControlRow[] | null;
  error: unknown | null;
};

type ModuleControlClient = {
  from: (table: string) => {
    select: (columns: string) => {
      in: (
        column: string,
        values: string[],
      ) => PromiseLike<ModuleControlQueryResult>;
    };
  };
};

export type ModuleControlSnapshot = {
  ok: boolean;
  enabled: Record<string, boolean>;
};

/**
 * Read the server-only Mangai module registry.
 * Missing rows and query errors fail closed: automation must not run without
 * a confirmed enabled state. The registry is never trusted from browser input.
 */
export async function loadModuleControlSnapshot(
  client: unknown,
  moduleKeys: readonly string[],
): Promise<ModuleControlSnapshot> {
  const db = client as ModuleControlClient;
  const keys = [...new Set(moduleKeys)];
  if (!keys.length) return { ok: true, enabled: {} };

  try {
    const { data, error } = await db
      .from("mangai_control_modules")
      .select("module_key,enabled")
      .in("module_key", keys);

    if (error || !Array.isArray(data)) {
      return {
        ok: false,
        enabled: Object.fromEntries(keys.map((key) => [key, false])),
      };
    }

    const rows = new Map(data.map((row) => [row.module_key, row.enabled]));
    return {
      ok: true,
      enabled: Object.fromEntries(
        keys.map((key) => [key, rows.get(key) === true]),
      ),
    };
  } catch {
    return {
      ok: false,
      enabled: Object.fromEntries(keys.map((key) => [key, false])),
    };
  }
}

export function isModuleEnabled(
  snapshot: ModuleControlSnapshot,
  moduleKey: string,
): boolean {
  if (!snapshot.ok || snapshot.enabled[moduleKey] !== true) return false;
  return moduleKey === "global_automation" ||
    snapshot.enabled.global_automation === true;
}
