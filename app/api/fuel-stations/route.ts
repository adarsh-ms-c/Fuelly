import { gunzipSync } from "node:zlib";

type Station = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

let cachedStations: { expiresAt: number; stations: Station[] } | null = null;

function parseCsvRow(row: string) {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < row.length; index += 1) {
    const character = row[index];
    if (character === '"' && quoted && row[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value);
  return values;
}

async function loadStations() {
  if (cachedStations && cachedStations.expiresAt > Date.now()) return cachedStations.stations;

  const response = await fetch("https://raw.githubusercontent.com/bertythomas/india-fuel-stations/main/data/by_source/iocl.csv.gz", {
    cache: "force-cache",
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("IndianOil pump data is temporarily unavailable.");

  const csv = gunzipSync(Buffer.from(await response.arrayBuffer())).toString("utf8");
  const lines = csv.split(/\r?\n/);
  const headers = parseCsvRow(lines[0]).map((header) => header.trim().toLowerCase());
  const column = (name: string) => headers.indexOf(name);
  const idIndex = column("source_id");
  const nameIndex = column("name");
  const addressIndex = column("address");
  const cityIndex = column("city");
  const stateIndex = column("state");
  const latitudeIndex = column("lat");
  const longitudeIndex = column("lon");

  if (latitudeIndex < 0 || longitudeIndex < 0) throw new Error("IndianOil pump data has an unexpected format.");

  const stations = lines.slice(1).flatMap((line) => {
    if (!line) return [];
    const fields = parseCsvRow(line);
    const latitude = Number(fields[latitudeIndex]);
    const longitude = Number(fields[longitudeIndex]);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    const address = [addressIndex >= 0 ? fields[addressIndex] : "", cityIndex >= 0 ? fields[cityIndex] : "", stateIndex >= 0 ? fields[stateIndex] : ""].filter(Boolean).join(", ");
    return [{
      id: fields[idIndex] || `iocl-${latitude}-${longitude}`,
      name: fields[nameIndex] || "IndianOil petrol pump",
      address,
      latitude,
      longitude,
    }];
  });

  cachedStations = { stations, expiresAt: Date.now() + 86400000 };
  return stations;
}

export async function GET() {
  try {
    const stations = await loadStations();
    return Response.json({ success: true, stations, count: stations.length });
  } catch (error) {
    return Response.json({ success: false, message: error instanceof Error ? error.message : "Could not load IndianOil pumps." }, { status: 502 });
  }
}
