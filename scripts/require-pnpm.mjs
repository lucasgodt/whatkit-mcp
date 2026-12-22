/**
 * `publishConfig` swaps the package's entry points from source to `dist`,
 * and only pnpm applies it. `npm publish` would succeed and ship a package
 * that points at files it does not contain.
 */
if (!(process.env["npm_config_user_agent"] ?? "").startsWith("pnpm/")) {
  console.error("Publish with `pnpm publish`: npm ignores publishConfig.exports and ships a broken package.");
  process.exit(1);
}
