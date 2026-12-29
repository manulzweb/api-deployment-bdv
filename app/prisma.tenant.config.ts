import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// docker compose reads .env at the repository root; an app/.env, if any, wins.
config({ path: ['.env', '../.env'], quiet: true });

/**
 * Prisma settings for the schema of ONE IES (prisma/tenant).
 * TENANT_SCHEMA names that schema, e.g. ies_demo_active; the migrations are
 * applied there. Used by scripts/migrate-tenants.ts. `prisma generate` does
 * not connect, so the variables may be missing there.
 */
const tenantSchema = process.env['TENANT_SCHEMA'];
if (
  tenantSchema !== undefined &&
  !/^(ies_[a-z0-9_]{2,40}|bdv_template)$/.test(tenantSchema)
) {
  throw new Error(`Invalid TENANT_SCHEMA: ${tenantSchema}`);
}

/**
 * Prisma waits 5 seconds by default. A busy server can take longer to answer,
 * and that would leave the IES as failed: out of the consolidated figures and
 * closed until the next run. DATABASE_URL can set another value.
 */
const CONNECT_TIMEOUT_SECONDS = '30';

function tenantUrl(): string | undefined {
  const base = process.env['DATABASE_URL'];
  if (!base || !tenantSchema) return undefined;
  const url = new URL(base);
  url.searchParams.set('schema', tenantSchema);
  if (!url.searchParams.has('connect_timeout')) {
    url.searchParams.set('connect_timeout', CONNECT_TIMEOUT_SECONDS);
  }
  return url.toString();
}

export default defineConfig({
  schema: 'prisma/tenant/schema.prisma',
  migrations: { path: 'prisma/tenant/migrations' },
  datasource: { url: tenantUrl() },
});
