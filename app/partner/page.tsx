
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Account = {
  token: string;
  user: {
    userId: string;
    name: string;
    email: string;
    role: string;
  };
};

type Order = {
  orderId: string;
  fuelType: string;
  quantity: number;
  fuelAmount: number;
  deliveryFee: number;
  totalAmount: number;
  status: string;
  address: string;
  latitude?: number | string;
  longitude?: number | string;
  customerLatitude?: number | string;
  customerLongitude?: number | string;
  customer_latitude?: number | string;
  customer_longitude?: number | string;
  customerLat?: number | string;
  customerLng?: number | string;
  deliveryLatitude?: number | string;
  deliveryLongitude?: number | string;
  lat?: number | string;
  lng?: number | string;
  createdAt: string;
  customerName?: string;
  customerPhone?: string;
  stationName?: string;
  stationAddress?: string;
  fuelStationName?: string;
  fuelStationAddress?: string;
  stationLatitude?: number | string;
  stationLongitude?: number | string;
  fuelStationLatitude?: number | string;
  fuelStationLongitude?: number | string;
  pickupStationLat?: number | string;
  pickupStationLng?: number | string;
  pickupStation?: {
    id?: string;
    name?: string;
    address?: string;
    latitude?: number | string;
    longitude?: number | string;
  };
  station?: { name?: string; address?: string; latitude?: number | string; longitude?: number | string };
  fuelStation?: { name?: string; address?: string; latitude?: number | string; longitude?: number | string };
  customerLocation?: { latitude?: number | string; longitude?: number | string; lat?: number | string; lng?: number | string };
  deliveryLocation?: { latitude?: number | string; longitude?: number | string; lat?: number | string; lng?: number | string };
  pickupStationId?: string;
  stationId?: string;
  fuelStationId?: string;
  pickupStationName?: string;
  pickupStationBrand?: string;
  pickupStationAddress?: string;
  pickupStationLatitude?: number | string;
  pickupStationLongitude?: number | string;
  pickupStationDistanceFromCustomerKm?: number | string;
  selectedStation?: { id?: string; name?: string; address?: string; latitude?: number | string; longitude?: number | string };
  pickup_station_id?: string;
  pickup_station_name?: string;
  pickup_station_address?: string;
  pickup_station_latitude?: number | string;
  pickup_station_longitude?: number | string;
  station_id?: string;
  station_latitude?: number | string;
  station_longitude?: number | string;
};

type StationFields = {
  id?: string;
  name?: string;
  address?: string;
  latitude?: number | string;
  longitude?: number | string;
};

function getStationCoordinates(order: Order) {
  const raw = order as Order & { pickup_station?: StationFields; selected_station?: StationFields };
  const nested = (order.pickupStation || order.selectedStation || order.station || order.fuelStation || raw.pickup_station || raw.selected_station) as StationFields | undefined;
  return {
    latitude: order.pickupStationLatitude ?? order.pickupStationLat ?? order.pickup_station_latitude ?? order.stationLatitude ?? order.station_latitude ?? order.fuelStationLatitude ?? nested?.latitude,
    longitude: order.pickupStationLongitude ?? order.pickupStationLng ?? order.pickup_station_longitude ?? order.stationLongitude ?? order.station_longitude ?? order.fuelStationLongitude ?? nested?.longitude,
  };
}

function getStationDetails(order: Order) {
  const raw = order as Order & { pickup_station?: StationFields; selected_station?: StationFields };
  const nested = (order.pickupStation || order.selectedStation || order.station || order.fuelStation || raw.pickup_station || raw.selected_station) as StationFields | undefined;
  return {
    id: order.pickupStationId || order.stationId || order.fuelStationId || order.pickup_station_id || order.station_id || nested?.id,
    name: order.pickupStationName || order.pickup_station_name || order.stationName || order.fuelStationName || nested?.name,
    address: order.pickupStationAddress || order.pickup_station_address || order.stationAddress || order.fuelStationAddress || nested?.address,
    ...getStationCoordinates(order),
  };
}

function normalizeLocationText(value?: string) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function resolveStationDetails(order: Order) {
  const station = getStationDetails(order);
  const hasCoordinates = Number.isFinite(Number(station.latitude)) && Number.isFinite(Number(station.longitude))
    && Math.abs(Number(station.latitude)) <= 90 && Math.abs(Number(station.longitude)) <= 180
    && station.latitude !== "" && station.longitude !== "";
  if (hasCoordinates) return { ...station, latitude: Number(station.latitude), longitude: Number(station.longitude) };
  if (!station.id && !station.name && !station.address) return null;

  try {
    const response = await fetch("/api/fuel-stations");
    const result = await response.json();
    if (!response.ok || !result.success || !Array.isArray(result.stations)) return null;
    const stations = result.stations as Array<{ id: string; name: string; address: string; latitude: number; longitude: number }>;
    let match = station.id ? stations.find((item) => String(item.id) === String(station.id)) : undefined;
    if (!match && station.name) {
      const name = normalizeLocationText(station.name);
      const matches = stations.filter((item) => normalizeLocationText(item.name) === name);
      if (matches.length === 1) match = matches[0];
    }
    if (!match && station.address) {
      const address = normalizeLocationText(station.address);
      const matches = stations.filter((item) => {
        const candidate = normalizeLocationText(item.address);
        return address.length >= 8 && candidate.length >= 8 && (candidate === address || candidate.includes(address) || address.includes(candidate));
      });
      if (matches.length === 1) match = matches[0];
    }
    return match ? { ...station, ...match } : null;
  } catch {
    return null;
  }
}

function getCustomerCoordinates(order: Order) {
  const raw = order as Order & { delivery_latitude?: number | string; delivery_longitude?: number | string };
  return {
    latitude: order.latitude ?? order.customerLatitude ?? order.customer_latitude ?? order.customerLat ?? order.deliveryLatitude ?? raw.delivery_latitude ?? order.customerLocation?.latitude ?? order.customerLocation?.lat ?? order.deliveryLocation?.latitude ?? order.deliveryLocation?.lat ?? order.lat,
    longitude: order.longitude ?? order.customerLongitude ?? order.customer_longitude ?? order.customerLng ?? order.deliveryLongitude ?? raw.delivery_longitude ?? order.customerLocation?.longitude ?? order.customerLocation?.lng ?? order.deliveryLocation?.longitude ?? order.deliveryLocation?.lng ?? order.lng,
  };
}

export default function PartnerPage() {
  const router = useRouter();
  const endpoint = "/api/partner";

  const [account, setAccount] = useState<Account | null>(null);
  const [availability, setAvailability] = useState<boolean | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrders, setActiveOrders] = useState<Order[]>([]);
  const [reachedStationOrders, setReachedStationOrders] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyOrder, setBusyOrder] = useState("");
  const [message, setMessage] = useState("");
  const onlineRef = useRef(false);

  const currentDelivery = activeOrders.find(
    (order) => !["DELIVERED", "CANCELLED"].includes(order.status)
  );

  const pickupLatitude = Number(currentDelivery?.pickupStationLatitude ?? currentDelivery?.stationLatitude);
  const pickupLongitude = Number(currentDelivery?.pickupStationLongitude ?? currentDelivery?.stationLongitude);
  const nearestStation = currentDelivery && Number.isFinite(pickupLatitude) && Number.isFinite(pickupLongitude) && (currentDelivery.pickupStationName || currentDelivery.stationName)
    ? {
        id: currentDelivery.pickupStationId || currentDelivery.orderId,
        name: currentDelivery.pickupStationName || currentDelivery.stationName || "Indian Oil station",
        brand: currentDelivery.pickupStationBrand || "IndianOil",
        address: currentDelivery.pickupStationAddress || currentDelivery.stationAddress || "",
        latitude: pickupLatitude,
        longitude: pickupLongitude,
        distanceMeters: Math.round(Number(currentDelivery.pickupStationDistanceFromCustomerKm ?? 0) * 1000),
      }
    : null;
  const stationLookupError = currentDelivery?.status === "ACCEPTED" && !nearestStation
    ? "The selected Indian Oil pickup station was not returned with this order."
    : "";

  const apiRequest = async (data: Record<string, unknown>) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (!result.success) {
      throw new Error(result.message || "Something went wrong.");
    }

    return result;
  };

  useEffect(() => {
    const saved = localStorage.getItem("fuel-account");

    if (!saved) {
      router.replace("/");
      return;
    }

    try {
      const parsed = JSON.parse(saved) as Account;

      if (String(parsed.user?.role).toUpperCase() !== "PARTNER") {
        router.replace("/");
        return;
      }

      setAccount(parsed);
    } catch {
      localStorage.removeItem("fuel-account");
      router.replace("/");
    }
  }, [router]);

  const loadOrders = useCallback(async (token: string) => {
    if (!onlineRef.current) {
      setOrders([]);
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const result = await apiRequest({
        action: "getAvailableOrders",
        token,
      });

      setOrders(onlineRef.current ? result.orders || [] : []);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to load orders."
      );
    } finally {
      setLoading(false);
    }
  }, []);

const loadActiveOrders = useCallback(async (token: string) => {
  try {
    const result = await apiRequest({
      action: "getPartnerOrders",
      token,
    });

    setActiveOrders(result.orders || []);
  } catch (error) {
    setMessage(
      error instanceof Error
        ? error.message
        : "Unable to load active deliveries."
    );
  }
}, []);
useEffect(() => {
  if (account) {
    loadActiveOrders(account.token);
  }
}, [account, loadActiveOrders]);

useEffect(() => {
  const hasActiveDelivery = activeOrders.some((order) =>
    ["ACCEPTED", "PICKED_UP", "ON_THE_WAY"].includes(order.status)
  );

  if (!account || !hasActiveDelivery) {
    return;
  }

  if (!endpoint) {
    setMessage("Live location sharing is unavailable because the Apps Script endpoint is not configured.");
    return;
  }

  if (!navigator.geolocation) {
    setMessage("GPS is not supported by this browser.");
    return;
  }

  let locationErrorShown = false;
  let updateErrorShown = false;

  const sendLocation = () => {
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "text/plain;charset=utf-8",
            },
            body: JSON.stringify({
              action: "updatePartnerLocation",
              token: account.token,
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            }),
          });

          const result = await response.json();

          if (!response.ok || !result.success) {
            throw new Error(result.message || "Location update failed.");
          }
          updateErrorShown = false;
        } catch (error) {
          if (!updateErrorShown) {
            const detail = error instanceof Error ? error.message : "Network request failed.";
            setMessage(`Could not share your live location. ${detail}`);
            updateErrorShown = true;
          }
        }
      },
      (error) => {
        if (!locationErrorShown) {
          setMessage("GPS permission is required to share your location.");
          locationErrorShown = true;
        }
      },
      {
  enableHighAccuracy: false,
  timeout: 30000,
  maximumAge: 5000,
}
    );
  };

  sendLocation();

  const interval = setInterval(sendLocation, 10000);

  return () => clearInterval(interval);
}, [account, activeOrders, endpoint]);

  useEffect(() => {
    if (!account || availability !== true) return;
    const interval = window.setInterval(() => {
      loadOrders(account.token);
      loadActiveOrders(account.token);
    }, 15000);
    return () => window.clearInterval(interval);
  }, [account, availability, loadOrders, loadActiveOrders]);

  const changeAvailability = async (online: boolean) => {
    if (!account) return;

    const wasOnline = onlineRef.current;
    if (!online) {
      onlineRef.current = false;
      setOrders([]);
    }

    setLoading(true);
    setMessage("");

    try {
      await apiRequest({
        action: "updatePartnerAvailability",
        token: account.token,
        availability: online,
      });

      onlineRef.current = online;
      setAvailability(online);

      if (online) {
        await loadOrders(account.token);
        setMessage("You are now online.");
      } else {
        setOrders([]);
        setMessage("You are now offline.");
      }
    } catch (error) {
      if (!online) onlineRef.current = wasOnline;
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to update availability."
      );
    } finally {
      setLoading(false);
    }
  };

  const acceptOrder = async (orderId: string) => {
    if (!account) return;
    if (!onlineRef.current || availability !== true) {
      setOrders([]);
      setMessage("Go online before viewing or accepting available orders.");
      return;
    }
    if (activeOrders.some((order) => !["DELIVERED", "CANCELLED"].includes(order.status))) {
      setMessage("Complete your current delivery before accepting another order.");
      return;
    }

    const offeredOrder = orders.find((order) => order.orderId === orderId);
    const station = offeredOrder ? await resolveStationDetails(offeredOrder) : null;
    const customerCoordinates = offeredOrder ? getCustomerCoordinates(offeredOrder) : null;
    const validCustomerLocation = customerCoordinates && Number.isFinite(Number(customerCoordinates.latitude)) && Number.isFinite(Number(customerCoordinates.longitude))
      && customerCoordinates.latitude !== "" && customerCoordinates.longitude !== ""
      && Math.abs(Number(customerCoordinates.latitude)) <= 90 && Math.abs(Number(customerCoordinates.longitude)) <= 180;
    if (!offeredOrder || !station || !validCustomerLocation) {
      setMessage(!station
        ? "The selected pump details are missing from this order. Refresh the order list; if this continues, the order service must return the selected pump ID, name, or address."
        : "The customer delivery coordinates are missing from this order. Refresh the order list; if this continues, the order service must return the customer's latitude and longitude.");
      return;
    }

    setBusyOrder(orderId);
    setMessage("");

    try {
      const acceptanceLocation = await new Promise<{ latitude: number; longitude: number }>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error("Location is required to accept this delivery and calculate its distance-based fee."));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
          () => reject(new Error("Allow location access to accept this order and calculate the delivery fee.")),
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
        );
      });

      const result = await apiRequest({
        action: "acceptOrder",
        token: account.token,
        orderId,
        acceptanceLatitude: acceptanceLocation.latitude,
        acceptanceLongitude: acceptanceLocation.longitude,
        customerLatitude: Number(customerCoordinates.latitude),
        customerLongitude: Number(customerCoordinates.longitude),
        deliveryFee: 30,
        deliveryFeeFixed: 30,
        deliveryFeeCalculation: "FIXED",
        pickupStationId: station.id,
        pickupStationName: station.name || "IndianOil petrol pump",
        pickupStationAddress: station.address || "",
        pickupStationLatitude: station.latitude,
        pickupStationLongitude: station.longitude,
      });

      setMessage(result.message || "Order accepted successfully.");
      await loadActiveOrders(account.token);
      await loadOrders(account.token);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to accept order."
      );
    } finally {
      setBusyOrder("");
    }
  };

const updateStatus = async (orderId: string, status: string) => {
  if (!account) return;

  setBusyOrder(orderId);
  setMessage("");

  try {
    const result = await apiRequest({
      action: "updateOrderStatus",
      token: account.token,
      orderId,
      status,
    });

    setMessage(result.message || "Order status updated successfully.");

    await loadActiveOrders(account.token);
    if (status === "DELIVERED") await loadOrders(account.token);
  } catch (error) {
    setMessage(
      error instanceof Error
        ? error.message
        : "Unable to update order status."
    );
  } finally {
    setBusyOrder("");
  }
};

  const logout = async () => {
    if (account) {
      try {
        await apiRequest({
          action: "logoutUser",
          token: account.token,
        });
      } catch {
        // Continue logging out even if the API request fails.
      }
    }

    localStorage.removeItem("fuel-account");
    router.push("/");
  };

  if (!account) {
    return (
      <main className="fuel-dashboard min-h-screen bg-slate-950 text-white flex items-center justify-center">
        Loading dashboard...
      </main>
    );
  }

  return (
    <main className="fuel-dashboard min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 bg-slate-900">
        <div className="mx-auto max-w-6xl px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Delivery Partner Dashboard</h1>
            <p className="text-sm text-slate-400 mt-1">
              Welcome, {account.user.name}
            </p>
          </div>

          <button
            onClick={logout}
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
          >
            Logout
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-8">
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <h2 className="text-lg font-semibold">Availability Status</h2>

              <p className="mt-2 text-sm text-slate-400">
                {availability === null
                  ? "Choose whether you are available for deliveries."
                  : availability
                    ? "You are online and can receive orders."
                    : "You are offline and will not receive orders."}
              </p>

              <p className="mt-3 text-sm">
                Status:{" "}
                <span
                  className={
                    availability === true
                      ? "text-green-400 font-semibold"
                      : availability === false
                        ? "text-red-400 font-semibold"
                        : "text-yellow-400 font-semibold"
                  }
                >
                  {availability === null
                    ? "Not set"
                    : availability
                      ? "ONLINE"
                      : "OFFLINE"}
                </span>
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => changeAvailability(true)}
                disabled={loading || availability === true}
                className="rounded-lg bg-green-600 px-5 py-3 font-semibold hover:bg-green-700 disabled:opacity-50"
              >
                Go Online
              </button>

              <button
                onClick={() => changeAvailability(false)}
                disabled={loading || availability === false}
                className="rounded-lg bg-red-600 px-5 py-3 font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                Go Offline
              </button>
            </div>
          </div>
        </section>

        {message && (
          <div className="mt-5 rounded-lg border border-slate-700 bg-slate-900 p-4 text-sm text-slate-200">
            {message}
          </div>
        )}

        {!currentDelivery && !busyOrder && <section className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-xl font-bold">Available Orders</h2>
              <p className="text-sm text-slate-400 mt-1">
                Orders waiting for a delivery partner.
              </p>
            </div>

            <button
              onClick={() => account && loadOrders(account.token)}
              disabled={loading || availability !== true}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
            >
              Refresh Orders
            </button>
          </div>

          {availability !== true ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-400">
              Go online to view available delivery orders.
            </div>
          ) : loading && orders.length === 0 ? (
            <p className="text-slate-400">Loading orders...</p>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
              <h3 className="font-semibold">No available orders</h3>
              <p className="mt-2 text-sm text-slate-400">
                New customer orders will appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {orders.map((order) => (
                <article
                  key={order.orderId}
                  className="rounded-xl border border-slate-800 bg-slate-900 p-6"
                >
                  <div className="flex justify-between gap-3">
                    <h3 className="font-bold text-lg">
                      {order.fuelType} Delivery
                    </h3>
                    <span className="text-xs rounded-full bg-yellow-900/50 px-3 py-1 text-yellow-300 h-fit">
                      {order.status}
                    </span>
                  </div>

                  <p className="mt-4 text-sm text-slate-400">
                    Order ID: {order.orderId}
                  </p>

                  <div className="mt-4 space-y-2 text-sm">
                    <p>
                      Fuel quantity:{" "}
                      <strong>{order.quantity} litres</strong>
                    </p>
                    <p>
                      Fuel amount:{" "}
                      <strong>₹{order.fuelAmount}</strong>
                    </p>
                    <p>
                      Delivery fee:{" "}
                      <strong>₹{order.deliveryFee}</strong>
                    </p>
                    <p className="text-lg">
                      Total:{" "}
                      <strong className="text-green-400">
                        ₹{order.totalAmount}
                      </strong>
                    </p>
                  </div>

                  <div className="mt-4 border-t border-slate-800 pt-4 text-sm text-slate-400">
                    Accept the order to receive the station pickup and customer delivery details.
                  </div>

                  <button
                    onClick={() => acceptOrder(order.orderId)}
                    disabled={busyOrder === order.orderId}
                    className="mt-5 w-full rounded-lg bg-blue-600 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50"
                  >
                    {busyOrder === order.orderId
                      ? "Accepting..."
                      : "Accept Order"}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>}

        {/* ACTIVE DELIVERIES */}
        <section className="mt-10">
          <div className="mb-5">
            <h2 className="text-xl font-bold">Active Deliveries</h2>
            <p className="mt-1 text-sm text-slate-400">
              Manage orders accepted by you.
            </p>
          </div>

          {!currentDelivery ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
              <h3 className="font-semibold">No active deliveries</h3>
              <p className="mt-2 text-sm text-slate-400">
                Accepted orders will appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {activeOrders.filter((order) => order.orderId === currentDelivery.orderId).map((order) => {
                const stationReached = reachedStationOrders.includes(order.orderId);
                const step = order.status === "ACCEPTED"
                  ? stationReached
                    ? { status: "PICKED_UP", label: "Picked up fuel" }
                    : { status: "", label: "Reached fuel station" }
                  : order.status === "PICKED_UP"
                    ? { status: "ON_THE_WAY", label: "Reached customer" }
                    : order.status === "ON_THE_WAY"
                      ? { status: "DELIVERED", label: "Order delivered" }
                      : null;
                const goingToStation = order.status === "ACCEPTED";
                const mapsUrl = goingToStation && nearestStation
                  ? `https://www.google.com/maps/dir/?api=1&destination=${nearestStation.latitude},${nearestStation.longitude}`
                  : !goingToStation
                    ? `https://www.google.com/maps/dir/?api=1&destination=${order.latitude},${order.longitude}`
                    : "";

                return (
                  <article
                    key={order.orderId}
                    className="rounded-xl border border-slate-800 bg-slate-900 p-6"
                  >
                    <div className="flex justify-between gap-3">
                      <h3 className="text-lg font-bold">
                        {order.fuelType} Delivery
                      </h3>

                      <span className="h-fit rounded-full bg-blue-900/50 px-3 py-1 text-xs text-blue-300">
                        {order.status.replaceAll("_", " ")}
                      </span>
                    </div>

                    <p className="mt-4 text-sm text-slate-400">
                      Order ID: {order.orderId}
                    </p>

                    <div className="mt-4 space-y-2 text-sm">
                      <p>
                        Fuel quantity: <strong>{order.quantity} litres</strong>
                      </p>
                      <p>
                        Total amount:{" "}
                        <strong className="text-green-400">
                          ₹{order.totalAmount}
                        </strong>
                      </p>
                    </div>

                    <div className="mt-4 border-t border-slate-800 pt-4">
                      <p className="text-sm font-semibold">{goingToStation ? "Fuel station pickup" : "Customer delivery"}</p>
                      {goingToStation ? (
                        <>
                          {nearestStation ? (
                            <>
                              <p className="mt-1 text-sm text-slate-200">{nearestStation.name}</p>
                              {nearestStation.address && <p className="mt-1 text-sm text-slate-400">{nearestStation.address}</p>}
                              <p className="mt-1 text-xs text-slate-400">Location: {nearestStation.latitude.toFixed(6)}, {nearestStation.longitude.toFixed(6)}</p>
                              <p className="mt-1 text-sm text-slate-400">About {(nearestStation.distanceMeters / 1000).toFixed(1)} km from the customer</p>
                              <p className="mt-1 text-xs text-slate-500">Fuel station data © OpenStreetMap contributors</p>
                            </>
                          ) : (
                            <p className="mt-1 text-sm text-amber-300">{stationLookupError || "Could not identify the nearest Indian Oil station."}</p>
                          )}
                          {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500">Directions to nearest Indian Oil station ↗</a>}
                          {nearestStation && <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="ml-2 mt-3 inline-flex text-xs text-slate-500 hover:text-slate-300">© OpenStreetMap</a>}
                        </>
                      ) : (
                        <>
                          <p className="mt-1 text-sm text-slate-300">{order.address}</p>
                          {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-sm font-medium text-blue-300 hover:text-blue-200">Open customer directions ↗</a>}
                          {order.customerName && <p className="mt-3 text-sm text-slate-400">Customer: <span className="text-slate-200">{order.customerName}</span></p>}
                          {order.customerPhone && order.status === "ON_THE_WAY" && <div className="mt-3 flex gap-3"><a href={`tel:${order.customerPhone}`} className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800">Call customer</a><a href={`sms:${order.customerPhone}`} className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800">Text customer</a></div>}
                        </>
                      )}
                    </div>

                    {step && (
                      <button
                        onClick={() => step.status
                          ? updateStatus(order.orderId, step.status)
                          : setReachedStationOrders((current) => current.includes(order.orderId) ? current : [...current, order.orderId])}
                        disabled={busyOrder === order.orderId}
                        className="mt-5 w-full rounded-lg bg-green-600 py-3 font-semibold hover:bg-green-700 disabled:opacity-50"
                      >
                        {busyOrder === order.orderId
                          ? "Updating..."
                          : step.label}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
