export function isSensitiveFileName(name: string): boolean {
  const lower = name.toLowerCase();

  return (
    lower === ".env" ||
    (lower.startsWith(".env.") && !lower.endsWith(".example")) ||
    lower === ".npmrc" ||
    lower === ".netrc" ||
    lower === ".git-credentials" ||
    lower === ".pypirc" ||
    lower === "credentials.json" ||
    lower === "secrets.json" ||
    lower === ".git" ||
    lower === ".ssh" ||
    lower === ".aws" ||
    lower === ".gnupg" ||
    lower.endsWith(".pem") ||
    lower.endsWith(".key") ||
    lower.endsWith(".p12") ||
    lower.endsWith(".pfx") ||
    lower.endsWith(".p8") ||
    lower.endsWith(".jks") ||
    lower.endsWith(".kdbx") ||
    lower === "id_rsa" ||
    lower === "id_ed25519" ||
    lower === "id_ecdsa" ||
    lower === "id_dsa"
  );
}

export function isSensitivePath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return normalized.split("/").some((segment) => isSensitiveFileName(segment));
}
