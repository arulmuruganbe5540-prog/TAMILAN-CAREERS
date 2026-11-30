import { assertEquals } from "@std/assert";
import {
  isModuleEnabled,
  loadModuleControlSnapshot,
} from "./mangai-module-control.ts";

function fakeClient(
  rows: Array<{ module_key: string; enabled: boolean }> | null,
  error: unknown | null = null,
) {
  return {
    from(table: string) {
      assertEquals(table, "mangai_control_modules");
      return {
        select(columns: string) {
          assertEquals(columns, "module_key,enabled");
          return {
            in(column: string, keys: string[]) {
              assertEquals(column, "module_key");
              return Promise.resolve({
                data: rows?.filter((row) => keys.includes(row.module_key)) ??
                  null,
                error,
              });
            },
          };
        },
      };
    },
  };
}

Deno.test("module snapshot enables only explicitly enabled registered modules", async () => {
  const snapshot = await loadModuleControlSnapshot(
    fakeClient([
      { module_key: "government_jobs", enabled: true },
      { module_key: "private_jobs", enabled: false },
    ]),
    ["government_jobs", "private_jobs", "international_jobs"],
  );
  assertEquals(snapshot.ok, true);
  assertEquals(isModuleEnabled(snapshot, "government_jobs"), true);
  assertEquals(isModuleEnabled(snapshot, "private_jobs"), false);
  assertEquals(isModuleEnabled(snapshot, "international_jobs"), false);
});

Deno.test("missing module registry row fails closed", async () => {
  const snapshot = await loadModuleControlSnapshot(
    fakeClient([{ module_key: "government_jobs", enabled: true }]),
    ["government_jobs", "international_jobs"],
  );
  assertEquals(snapshot.ok, true);
  assertEquals(isModuleEnabled(snapshot, "international_jobs"), false);
});

Deno.test("module registry query error fails closed for every requested module", async () => {
  const snapshot = await loadModuleControlSnapshot(
    fakeClient(null, new Error("database unavailable")),
    ["government_jobs"],
  );
  assertEquals(snapshot.ok, false);
  assertEquals(isModuleEnabled(snapshot, "government_jobs"), false);
});

Deno.test("empty module request performs no lookup and succeeds", async () => {
  const snapshot = await loadModuleControlSnapshot(fakeClient([]), []);
  assertEquals(snapshot, { ok: true, enabled: {} });
});
