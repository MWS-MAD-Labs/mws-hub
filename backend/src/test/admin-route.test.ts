import { afterEach, beforeAll, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { Hono } from "hono";
import { ResponseError } from "../error/response-error";
import * as centralClient from "../lib/central-client";
import { clearHubAccessCacheForTest } from "../lib/hub-access-gate";
import type { SessionVariables } from "../type/hono-context";
import type { HubUser } from "../type/central-type";

// signSession/verifySession (used via sessionAuthMiddleware inside
// adminRoute, and directly below) now check a real DB row
// (session_version) - tests are hermetic (see .github/workflows/ci-cd.yml),
// so this stands in for it with a plain in-memory map instead of a live
// Postgres.
const sessionVersions = new Map<string, number>();
const loginSessions = new Map<string, { id: string; central_id: string; account_version: number; expires_at: Date; revoked_at: Date | null }>();
let nextSessionId = 1;

mock.module("../lib/prisma", () => ({
  prisma: {
    userSession: {
      upsert: async ({
        where,
        create,
      }: {
        where: { central_id: string };
        create: { session_version: number };
      }) => {
        const next = sessionVersions.get(where.central_id) ?? create.session_version;
        sessionVersions.set(where.central_id, next);
        return { central_id: where.central_id, session_version: next };
      },
      findUnique: async ({ where }: { where: { central_id: string } }) => {
        if (!sessionVersions.has(where.central_id)) return null;
        return { central_id: where.central_id, session_version: sessionVersions.get(where.central_id)! };
      },
    },
    loginSession: {
      create: async ({ data }: { data: { central_id: string; account_version: number; expires_at: Date } }) => {
        const row = { id: `session-${nextSessionId++}`, central_id: data.central_id, account_version: data.account_version, expires_at: data.expires_at, revoked_at: null };
        loginSessions.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: { where: { id: string } }) => loginSessions.get(where.id) ?? null,
    },
  },
}));

const { adminRoute } = await import("../route/admin-route");
const { signSession } = await import("../lib/session");

const TEST_MAD_LABS_UNIT_ID = "cmsr1gmkh000akz7bzjgdv6dq";

type DashboardBody = {
  data: {
    message: string;
    unitId: string | null;
  };
};

type ErrorBody = {
  errors: string;
};

beforeAll(() => {
  process.env.JWT_SECRET = "test-jwt-secret-for-bun-test";
});

beforeEach(() => clearHubAccessCacheForTest());

afterEach(() => {
  clearHubAccessCacheForTest();
  delete process.env.HUB_CENTRAL_ACCESS_MODE;
  mock.restore();
});

function employee(
  personId: string,
  overrides: Partial<HubUser & { source: "employee" }> = {},
): HubUser {
  return {
    source: "employee",
    id: "emp-1",
    person_id: personId,
    employee_id: "E001",
    full_name: "Test Employee",
    nick_name: null,
    email: "employee@millennia21.id",
    photo_url: null,
    unit: "MAD Lab",
    unit_id: TEST_MAD_LABS_UNIT_ID,
    unitId: TEST_MAD_LABS_UNIT_ID,
    job_position: null,
    job_level: null,
    status: "ACTIVE",
    employment_type: null,
    ...overrides,
  } as HubUser;
}

function withRole(personId: string, permissions: string[]) {
  spyOn(centralClient, "lookupApplicationEntitlement").mockResolvedValue({
    id: "group:rule-1",
    person_id: personId,
    application_id: "hub",
    organization_id: "org-1",
    role: "ROLE",
    permissions,
    is_active: true,
    version: 1,
  } as never);
}

function buildApp() {
  const app = new Hono<{ Variables: SessionVariables }>();
  app.route("/admin", adminRoute);
  app.onError((err, c) => {
    if (err instanceof ResponseError) {
      return c.json({ errors: err.message }, err.status as 400);
    }
    throw err;
  });
  return app;
}

async function openDashboard(user: HubUser) {
  spyOn(centralClient, "resolveCentralIdentityById").mockResolvedValue(user);
  const token = await signSession(user);
  return buildApp().request("/admin/dashboard-data", { headers: { Cookie: `hub_session=${token}` } });
}

describe("adminRoute", () => {
  it("admits someone whose role carries hub.admin and returns the simple dashboard message", async () => {
    const personId = "admin-route-admin-person";
    process.env.HUB_CENTRAL_ACCESS_MODE = "enforce";
    withRole(personId, ["hub.use", "hub.admin"]);
    const res = await openDashboard(employee(personId));

    expect(res.status).toBe(200);
    const body = (await res.json()) as DashboardBody;
    expect(body.data.message).toBe("Halo, Saya admin dari MAD Lab");
    expect(body.data.unitId).toBe(TEST_MAD_LABS_UNIT_ID);
  });

  it("refuses a staff role, also in the MAD Labs unit", async () => {
    const personId = "admin-route-staff-person";
    process.env.HUB_CENTRAL_ACCESS_MODE = "enforce";
    withRole(personId, ["hub.use"]);
    const res = await openDashboard(employee(personId));

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorBody;
    expect(body.errors).toBe("Access denied. The Admin Dashboard needs the hub.admin permission in Central.");
  });
});
