const appsScriptUrl =
  process.env.APPS_SCRIPT_URL || process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;

const allowedActions = new Set([
  "getAvailableOrders",
  "getPartnerOrders",
  "updatePartnerAvailability",
  "acceptOrder",
  "updateOrderStatus",
  "updatePartnerLocation",
  "logoutUser",
]);

export async function POST(request: Request) {
  if (!appsScriptUrl) {
    return Response.json(
      { success: false, message: "Apps Script endpoint is not configured on the server." },
      { status: 503 },
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { success: false, message: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  if (typeof payload.action !== "string" || !allowedActions.has(payload.action)) {
    return Response.json(
      { success: false, message: "Unsupported partner action." },
      { status: 400 },
    );
  }

  try {
    const upstream = await fetch(appsScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    const body = await upstream.text();
    let result: unknown;
    try {
      result = JSON.parse(body);
    } catch {
      return Response.json(
        { success: false, message: "Apps Script returned an invalid response." },
        { status: 502 },
      );
    }

    return Response.json(result, { status: upstream.ok ? 200 : upstream.status });
  } catch {
    return Response.json(
      { success: false, message: "Could not reach Apps Script. Check the deployment URL and availability." },
      { status: 502 },
    );
  }
}
