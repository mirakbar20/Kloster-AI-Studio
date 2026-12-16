export function isSensitiveFileName(name: string): boolean {
  const lower = name.toLowerCase();

  return (
    lower === ".env" ||
    (lower.startsWith(".env.") && !lower.endsWith(".example")) ||
    lower.endsWith(".pem") ||
    lower.endsWith(".key") ||
    lower.endsWith(".p12") ||
    lower.endsWith(".pfx") ||
    lower === "id_rsa" ||
    lower === "id_ed25519"
  );
}

export function isSensitivePath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  const name = normalized.split("/").at(-1) ?? "";

  return isSensitiveFileName(name);
}
