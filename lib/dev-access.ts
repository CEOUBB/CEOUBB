export async function requestDevAccess(
  role: "student" | "teacher",
  askForKey: () => string | null
): Promise<Response> {
  const attempt = (headers: Record<string, string>) =>
    fetch("/api/auth/dev-login", {
      method: "POST",
      headers,
      body: JSON.stringify({ role }),
    });

  const firstResponse = await attempt({ "Content-Type": "application/json" });

  if (firstResponse.status !== 404) {
    return firstResponse;
  }

  const key = askForKey()?.trim();

  if (!key) {
    return firstResponse;
  }

  return attempt({ "Content-Type": "application/json", "x-dev-auth-secret": key });
}
