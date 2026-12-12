import fs from "node:fs";

const raw = fs.readFileSync(0, "utf8").trim();
if (!raw) {
  process.stdout.write(JSON.stringify({ decision: "allow" }) + "\n");
  process.exit(0);
}

let payload = {};
try {
  payload = JSON.parse(raw);
} catch {
  process.stdout.write(
    JSON.stringify({ decision: "ask", reason: "Hook received unparseable stdin" }) + "\n"
  );
  process.exit(0);
}

const args = payload?.toolCall?.args ?? {};
const pathArg = String(args.Path ?? args.path ?? "");
const cmdArg = String(args.CommandLine ?? args.commandLine ?? "");

const isEnvFile =
  /(^|[\\/])\.env(\..+)?$/i.test(pathArg) && !/\.env\.example$/i.test(pathArg);
const touchesEnvInShell =
  /(^|[\s"'`\\/])\.env(\.(local|production|development))?([\s"'`]|$)/i.test(cmdArg) &&
  !/\.env\.example/i.test(cmdArg);
const dumpsKey =
  /\bGEMINI_API_KEY\b/i.test(cmdArg) &&
  /\b(echo|printenv|printf|console\.log|Write-Output|Get-ChildItem\s+Env:)\b/i.test(cmdArg);

if (isEnvFile || touchesEnvInShell || dumpsKey) {
  process.stdout.write(
    JSON.stringify({
      decision: "deny",
      reason:
        "Blocked by briefready-secret-guard: direct agent access to .env or GEMINI_API_KEY is forbidden."
    }) + "\n"
  );
  process.exit(0);
}

process.stdout.write(JSON.stringify({ decision: "allow" }) + "\n");
