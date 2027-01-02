const SENSITIVE_NAMES = new Set([
  ".git",
  ".hg",
  ".svn",
  ".ssh",
  ".aws",
  ".azure",
  ".gnupg",
  ".kube",
  ".docker",
  ".npmrc",
  ".yarnrc",
  ".yarnrc.yml",
  ".netrc",
  "_netrc",
  ".git-credentials",
  ".pypirc",
  ".pgpass",
  "pgpass.conf",
  ".my.cnf",
  ".mylogin.cnf",
  ".htpasswd",
  ".htdigest",
  ".vault-token",
  ".dockercfg",
  ".s3cfg",
  ".boto",
  ".terraformrc",
  "terraform.rc",
  "kubeconfig",
  "wp-config.php",
  "application_default_credentials.json",
  "credentials.json",
  "credentials.toml",
  "credentials.yml",
  "credentials.yaml",
  "credentials.tfrc.json",
  "secrets.json",
  "secrets.toml",
  "secrets.yml",
  "secrets.yaml",
  "id_rsa",
  "id_dsa",
  "id_ecdsa",
  "id_ecdsa_sk",
  "id_ed25519",
  "id_ed25519_sk",
  "id_xmss",
]);

const SENSITIVE_SUFFIXES = [
  ".env",
  ".pem",
  ".key",
  ".ppk",
  ".p8",
  ".p12",
  ".pfx",
  ".jks",
  ".keystore",
  ".kdb",
  ".kdbx",
  ".ovpn",
  ".kubeconfig",
  ".tfstate",
  ".tfvars",
  ".tfvars.json",
];

const BACKUP_SUFFIX = /^(.+?)(?:~|\.(?:bak|backup|old|orig|save|swp|swo))$/;
const WINDOWS_SHORT_NAME = /^[^.]{1,6}~\d{1,4}(?:\.[^.]{0,3})?$/;
const CREDENTIAL_JSON =
  /service[-_]?account.*\.json$|firebase-adminsdk.*\.json$|^client_secret.*\.json$/;

function matchesSensitiveName(name: string): boolean {
  return (
    SENSITIVE_NAMES.has(name) ||
    SENSITIVE_SUFFIXES.some((suffix) => name.endsWith(suffix)) ||
    (name.startsWith(".env") && !name.endsWith(".example")) ||
    name.startsWith("kloster-recovery-key") ||
    CREDENTIAL_JSON.test(name)
  );
}

/** Mirrors `is_sensitive_file` in the Rust host, which stays authoritative. */
export function isSensitiveFileName(name: string): boolean {
  let base = name
    .toLowerCase()
    .split(":")[0]
    .replace(/[ .]+$/, "");

  if (WINDOWS_SHORT_NAME.test(base)) {
    return true;
  }

  for (;;) {
    if (matchesSensitiveName(base)) {
      return true;
    }

    const stripped = BACKUP_SUFFIX.exec(base)?.[1];

    if (!stripped) {
      return false;
    }

    if (stripped.startsWith(".") && matchesSensitiveName(stripped.slice(1))) {
      return true;
    }

    base = stripped;
  }
}

export function isSensitivePath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return normalized.split("/").some((segment) => isSensitiveFileName(segment));
}
