#!/usr/bin/env node
/**
 * Builds the four Hostinger "Web app" packages from this monorepo and, with
 * --push, commits each one to its own branch (hostinger/api, hostinger/admin,
 * hostinger/driver, hostinger/app) for Hostinger's GitHub deploy.
 *
 * Hostinger installs with npm from each package's own package.json, so the
 * workspace packages are copied into vendor/ and referenced as file: deps.
 *
 *   DOMAIN=wateros.example.com node deploy/hostinger/build.mjs [--push]
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = path.join(root, "deploy/hostinger/out");
const domain = process.env.DOMAIN;
if (!domain) throw new Error("Set DOMAIN, for example DOMAIN=wateros.example.com");
const apiUrl = `https://api.${domain}`;
const push = process.argv.includes("--push");

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: "inherit", cwd: root, ...opts });
const readJson = (p) => JSON.parse(readFileSync(path.join(root, p), "utf8"));
const write = (p, data) => writeFileSync(p, typeof data === "string" ? data : `${JSON.stringify(data, null, 2)}\n`);
const workspace = (deps = {}) => Object.fromEntries(Object.entries(deps).filter(([, v]) => !String(v).startsWith("workspace:")));

/** Copies a built workspace package into dir/vendor/<name>, pointing its workspace deps at siblings. */
function vendor(dir, pkgDir, files) {
  const pkg = readJson(`${pkgDir}/package.json`);
  const name = pkg.name.split("/")[1];
  const dest = path.join(dir, "vendor", name);
  mkdirSync(dest, { recursive: true });
  for (const f of files) cpSync(path.join(root, pkgDir, f), path.join(dest, f), { recursive: true });
  for (const [dep, v] of Object.entries(pkg.dependencies ?? {})) {
    if (String(v).startsWith("workspace:")) pkg.dependencies[dep] = `file:../${dep.split("/")[1]}`;
  }
  delete pkg.devDependencies;
  delete pkg.scripts;
  write(path.join(dest, "package.json"), pkg);
}

function lockfile(dir) {
  run("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: dir });
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Build everything once, with the browser apps pointed at the live API.
run("pnpm", ["build"], { env: { ...process.env, VITE_API_URL: apiUrl, VITE_TENANT: process.env.CUSTOMER_APP_TENANT ?? "saraab" } });

// API: prebuilt, so Hostinger only installs and starts it. Hostinger's Node
// runner loads the entry file with require(), which cannot load an ES module
// that uses top-level await (dist/main.js does), so server.cjs imports it.
{
  const dir = path.join(out, "api");
  const pkg = readJson("apps/api/package.json");
  cpSync(path.join(root, "apps/api/dist"), path.join(dir, "dist"), { recursive: true });
  vendor(dir, "packages/validation", ["dist"]);
  vendor(dir, "packages/db", ["dist", "migrations"]);
  write(path.join(dir, "package.json"), {
    name: "water-os-api", version: pkg.version, private: true, type: "module",
    main: "server.cjs", engines: { node: ">=22" },
    scripts: { start: "node server.cjs" },
    dependencies: { ...workspace(pkg.dependencies), "@water-os/db": "file:vendor/db", "@water-os/validation": "file:vendor/validation" },
  });
  write(path.join(dir, "server.cjs"), [
    "// Entry file for Hostinger: its runner require()s this, and it loads the ES module app.",
    'import("./dist/main.js").catch((err) => {',
    "  console.error(err);",
    "  process.exit(1);",
    "});",
    "",
  ].join("\n"));
  write(path.join(dir, ".env.example"), [
    "NODE_ENV=production",
    "DATABASE_ADMIN_URL=", "APP_DB_PASSWORD=", "JWT_SECRET=",
    "MIGRATE_ON_START=on", "SEED_DEMO=on", "DEMO_SHOW_SIGNIN_CODES=on", "DB_DRIVER=neon-ws",
    `CORS_ORIGINS=https://admin.${domain},https://driver.${domain},https://app.${domain}`,
    "",
  ].join("\n"));
  lockfile(dir);
}

// Admin: Next.js source that Hostinger builds itself (its Next.js flow).
{
  const dir = path.join(out, "admin");
  const pkg = readJson("apps/admin-web/package.json");
  for (const f of ["src", "next.config.ts", "postcss.config.mjs", "tsconfig.json", "next-env.d.ts"]) {
    cpSync(path.join(root, "apps/admin-web", f), path.join(dir, f), { recursive: true });
  }
  vendor(dir, "packages/validation", ["dist"]);
  vendor(dir, "packages/ui", ["src"]);
  write(path.join(dir, "package.json"), {
    ...pkg, name: "water-os-admin", engines: { node: ">=22" },
    // Webpack, not Turbopack: Turbopack's workers talk over a loopback TCP port,
    // which Hostinger's shared build machines refuse (ECONNREFUSED 127.0.0.1).
    scripts: { build: "next build --webpack", start: "next start" },
    dependencies: { ...workspace(pkg.dependencies), "@water-os/ui": "file:vendor/ui", "@water-os/validation": "file:vendor/validation" },
  });
  write(path.join(dir, ".env.example"), `NODE_ENV=production\nAPI_URL=${apiUrl}\n`);
  lockfile(dir);
}

// Driver and customer apps: plain static files (no package.json, so Hostinger serves them as a static site).
cpSync(path.join(root, "apps/driver-app/dist"), path.join(out, "driver"), { recursive: true });
cpSync(path.join(root, "apps/customer-app/dist"), path.join(out, "app"), { recursive: true });

if (push) {
  const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root }).toString().trim();
  for (const name of ["api", "admin", "driver", "app"]) {
    const dir = path.join(out, name);
    const git = (...a) => run("git", a, { cwd: dir });
    git("init", "-q", "-b", `hostinger/${name}`);
    git("add", "-A");
    git("-c", "user.name=Water OS deploy", "-c", "user.email=deploy@invalid", "commit", "-q", "-m", `Hostinger ${name} build from ${sha}`);
    git("push", "-f", execFileSync("git", ["remote", "get-url", "origin"], { cwd: root }).toString().trim(), `hostinger/${name}`);
  }
}
console.log(`Built ${out}`);
